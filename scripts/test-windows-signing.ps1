# No signing credential, certificate installation, MSI installation or network
# timestamp request required. Uses a genuinely signed Windows SDK test input.
param([string]$UnsignedMsiFixture)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. "$PSScriptRoot\windows-signing-common.ps1"
$entry = "$PSScriptRoot\sign-windows.ps1"
$tool = Resolve-SignTool
$temp = [IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))).FullName
$keys = @('WINDOWS_CODE_SIGNING_CERT_PATH','WINDOWS_CODE_SIGNING_PUBLISHER','WINDOWS_CODE_SIGNING_CERT_THUMBPRINT',
    'CRACK_CODE_SIGN_PFX','CRACK_CODE_SIGN_THUMBPRINT')
$saved = @{}
function Expect-Failure([scriptblock]$Action, [string]$Pattern) {
    try { & $Action } catch {
        if ($_.Exception.Message -notmatch $Pattern) { throw }
        Write-Host "Rejected as expected: $Pattern"
        return
    }
    throw "Expected a failure matching: $Pattern"
}
try {
    foreach ($key in $keys) {
        $saved[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key,$null)
    }
    Expect-Failure { & $entry -Preflight } 'Signing is mandatory'
    $env:CRACK_ALLOW_UNSIGNED = '1'
    & $entry -Preflight
    $unsigned = Join-Path $temp 'unsigned.txt'
    [IO.File]::WriteAllText($unsigned, 'leave me alone')
    $before = (Get-FileHash -LiteralPath $unsigned).Hash
    & $entry -Path $unsigned
    if ((Get-FileHash -LiteralPath $unsigned).Hash -ne $before) { throw 'Unsigned skip rewrote the file.' }
    Remove-Item Env:CRACK_ALLOW_UNSIGNED
    $dir = [IO.Directory]::CreateDirectory((Join-Path $temp 'path with spaces')).FullName
    $binary = Join-Path $dir 'native.payload'
    [IO.File]::Copy($tool, $binary)
    [IO.File]::WriteAllText((Join-Path $dir 'asset.txt'), 'not a PE')
    if (!(Test-PortableExecutable $binary)) { throw 'Missed extensionless PE' }
    Expect-Failure { & $entry -Path $temp -VerifyOnly } 'Unexpected signer'
    $env:WINDOWS_CODE_SIGNING_PUBLISHER = 'Microsoft Corporation'
    $env:WINDOWS_CODE_SIGNING_CERT_THUMBPRINT = (Get-AuthenticodeSignature -LiteralPath $tool).SignerCertificate.Thumbprint
    & $entry -Path $temp -VerifyOnly
    $env:WINDOWS_CODE_SIGNING_CERT_THUMBPRINT = '0' * 40
    Expect-Failure { & $entry -Path $temp -VerifyOnly } 'Unexpected signer'
    $bad = Join-Path $dir 'broken.dll'
    [IO.File]::WriteAllText($bad, 'MZ')
    Expect-Failure { & $entry -Path $bad -VerifyOnly } 'Expected a PE'
    $stream = [IO.File]::Open($binary,'Open','ReadWrite')
    try {
        $stream.Position = 0x40
        $value = $stream.ReadByte()
        $stream.Position = 0x40
        $stream.WriteByte($value -bxor 1)
    } finally { $stream.Dispose() }
    Expect-Failure { & $entry -Path $binary -VerifyOnly } 'verification failed'
    if ($UnsignedMsiFixture) {
        # A current-version, disposable build from the real WiX template. Check
        # the inner gate directly: a trusted outer wrapper cannot fix this EXE.
        . "$PSScriptRoot\windows-msi-payload.ps1"
        $config = [IO.File]::ReadAllText("$PSScriptRoot\..\desktop\src-tauri\tauri.conf.json") | ConvertFrom-Json
        $signTool = $tool
        $publisher = $config.bundle.publisher
        Expect-Failure { Assert-MsiPayload $UnsignedMsiFixture '' '' '' } 'verification failed.*\\File\\Path$'
    }
    Write-Host 'Windows signing regression checks passed.'
} finally {
    foreach ($key in $saved.Keys) { [Environment]::SetEnvironmentVariable($key,$saved[$key]) }
    [IO.Directory]::Delete($temp, $true)
}
