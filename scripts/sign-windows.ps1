#requires -Version 5.1
[CmdletBinding(DefaultParameterSetName='Files')]
param(
    [Parameter(Mandatory, ParameterSetName='Files')][string]$Path,
    [Parameter(ParameterSetName='Files')][switch]$VerifyOnly,
    [Parameter(ParameterSetName='Files')][switch]$BundleHook,
    [Parameter(ParameterSetName='Files')][string]$ExportServiceHost,
    [Parameter(Mandatory, ParameterSetName='Check')][switch]$Preflight
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. "$PSScriptRoot\windows-signing-common.ps1"
. "$PSScriptRoot\windows-msi-payload.ps1"
$config = [IO.File]::ReadAllText("$PSScriptRoot\..\desktop\src-tauri\tauri.conf.json") | ConvertFrom-Json
$publisher = $env:WINDOWS_CODE_SIGNING_PUBLISHER
if (!$publisher) { $publisher = $config.bundle.publisher }
$pin = $env:WINDOWS_CODE_SIGNING_CERT_THUMBPRINT
if (!$pin) { $pin = $env:CRACK_CODE_SIGN_THUMBPRINT }
$pin = "$pin" -replace '\s',''
if ($pin -and $pin -notmatch '^[a-f0-9]{40}$') { throw 'Expected a 40-hex leaf certificate thumbprint.' }
$pfx = $env:WINDOWS_CODE_SIGNING_CERT_PATH
if (!$pfx) { $pfx = $env:CRACK_CODE_SIGN_PFX }
$tsa = $env:WINDOWS_TIMESTAMP_SERVER
if (!$tsa) { $tsa = $env:CRACK_CODE_SIGN_TIMESTAMP_URL }
if (!$tsa) { $tsa = 'http://timestamp.digicert.com' }
if (!$VerifyOnly -and !$pin -and !$pfx) {
    # Local desktop builds have no CA certificate. CI and publish never set this flag.
    if ($env:CRACK_ALLOW_UNSIGNED -eq '1') {
        Write-Host 'Unsigned local build: no code-signing certificate configured. Skipping Authenticode.'
        return
    }
    throw 'Signing is mandatory: configure WINDOWS_CODE_SIGNING_CERT_THUMBPRINT or WINDOWS_CODE_SIGNING_CERT_PATH.'
}
$signTool = Resolve-SignTool
$cert = $null
$password = $null
try {
    if (!$VerifyOnly) {
        if ($tsa -notmatch '^https?://' -or ![Uri]::IsWellFormedUriString($tsa, 'Absolute')) { throw 'Invalid timestamp URL.' }
        $store = $env:WINDOWS_CODE_SIGNING_STORE
        if (!$store) { $store = 'CurrentUser' }
        if ($store -notin 'CurrentUser','LocalMachine') { throw 'Expected CurrentUser or LocalMachine certificate store.' }
        if ($pfx) {
            # Use a temporary, non-exportable user key; never put the password in a
            # SignTool argument, command transcript, persisted store or config file.
            $password = [Security.SecureString]::new()
            $secret = $env:WINDOWS_CODE_SIGNING_CERT_PASSWORD
            if (!$secret) { $secret = $env:CRACK_CODE_SIGN_PFX_PASSWORD }
            foreach ($c in "$secret".ToCharArray()) { $password.AppendChar($c) }
            $password.MakeReadOnly()
            $cert = [Security.Cryptography.X509Certificates.X509Certificate2]::new(
                (Get-Item -LiteralPath $pfx).FullName, $password, 'UserKeySet')
        } else {
            $cert = Get-Item -LiteralPath "Cert:\$store\My\$pin" -ErrorAction Stop
        }
        $eku = $cert.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.37' }
        if (!$cert.HasPrivateKey -or $cert.Subject -eq $cert.Issuer -or
            !$eku -or '1.3.6.1.5.5.7.3.3' -notin $eku.EnhancedKeyUsages.Value -or
            $cert.PublicKey.Oid.Value -ne '1.2.840.113549.1.1.1' -or
            $cert.GetNameInfo('SimpleName',$false) -ine $publisher -or
            ($pin -and $cert.Thumbprint -ine $pin) -or !$cert.Verify()) {
            throw 'Need the expected publisher, trusted current RSA code-signing certificate and accessible private key.'
        }
        $pin = $cert.Thumbprint
        if ($Preflight) { Write-Host "Release identity: $publisher [$pin]"; return }
    }

    $item = Get-Item -LiteralPath $Path
    if ($item.PSIsContainer) {
        $files = @(Get-ChildItem -LiteralPath $item.FullName -Recurse -File -Force |
            Where-Object { Test-SigningCandidate $_.FullName $_.Name } | Sort-Object @{Expression={$_.Extension -ieq '.msi'}}, FullName)
    } else {
        if (!(Test-SigningCandidate $item.FullName $item.Name)) { throw "Not a PE binary or MSI: $Path" }
        $files = @($item)
    }
    if (!$files.Count) { throw 'No signable release files found.' }
    if ($ExportServiceHost -and (!$VerifyOnly -or $item.PSIsContainer -or $item.Extension -ine '.msi')) {
        throw '-ExportServiceHost requires -VerifyOnly on one MSI.'
    }
    foreach ($file in $files) {
        $full = $file.FullName
        $msi = $file.Extension -ieq '.msi'
        if (!$VerifyOnly) {
            if ($msi) {
                $expected = ''
                if ($BundleHook) {
                    # Tauri has patched/signed the main EXE at this instant. After
                    # packaging it restores an unsigned compiler output in its place.
                    $main = Join-Path $file.Directory.Parent.Parent.FullName "$($config.mainBinaryName).exe"
                    $expected = (Get-FileHash -LiteralPath $main).Hash
                }
                Assert-MsiPayload $full $pin $expected ''
            }
            $old = Get-AuthenticodeSignature -LiteralPath $full
            if ($old.SignerCertificate -and $old.SignerCertificate.Thumbprint -ine $pin) {
                throw "Refusing to overwrite another publisher's signature: $full"
            }
            if ($pfx) {
                $signed = Set-AuthenticodeSignature -LiteralPath $full -Certificate $cert -HashAlgorithm SHA256 -IncludeChain NotRoot
                if ($signed.Status -ne 'Valid') { throw "PFX signing failed: $full ($($signed.Status))" }
                & $signTool timestamp /tr $tsa /td SHA256 $full
            } else {
                $options = @('sign','/s','My','/sha1',$pin,'/fd','SHA256','/tr',$tsa,'/td','SHA256')
                if ($store -eq 'LocalMachine') { $options += '/sm' }
                & $signTool @options $full
            }
            if ($LASTEXITCODE -ne 0) { throw "Signing/timestamp failed ($LASTEXITCODE): $full" }
        }
        $actualPin = Assert-ReleaseSignature $full $publisher $pin
        if ($msi -and $VerifyOnly) { Assert-MsiPayload $full $actualPin '' $ExportServiceHost }
        if ($msi -and $BundleHook -and $env:CRACK_SIGNING_RECEIPT_DIR) {
            # Unique to this build. A stale MSI from a different target/version
            # (or --no-sign / --no-bundle) must never be selected for publication.
            [IO.File]::WriteAllText((Join-Path $env:CRACK_SIGNING_RECEIPT_DIR 'msi.json'),
                (@{ path=$full; sha256=(Get-FileHash -LiteralPath $full).Hash } | ConvertTo-Json))
        }
    }
} finally {
    if ($cert) { $cert.Dispose() }
    if ($password) { $password.Dispose() }
}
