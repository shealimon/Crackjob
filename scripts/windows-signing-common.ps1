# Shared by the Windows PowerShell 5.1 release tools. No certificate material is
# written to disk by these functions. Candidate directories must be distribution
# staging directories, never an entire Cargo target or dependency cache.
function Test-PortableExecutable([string]$File) {
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($File))
    try {
        if ($reader.BaseStream.Length -lt 64 -or $reader.ReadUInt16() -ne 0x5a4d) { return $false }
        $reader.BaseStream.Position = 0x3c
        $offset = $reader.ReadInt32()
        if ($offset -lt 64 -or $offset -gt $reader.BaseStream.Length - 24) { return $false }
        $reader.BaseStream.Position = $offset
        return $reader.ReadUInt32() -eq 0x4550
    } finally { $reader.Dispose() }
}

function Test-SigningCandidate([string]$File, [string]$Name) {
    if ([IO.Path]::GetExtension($Name) -ieq '.msi') { return $true }
    if (Test-PortableExecutable $File) { return $true }
    if ($Name -match '\.(exe|dll|node|sys|ocx|cpl|scr|pyd|efi|ax)$') {
        throw "Expected a PE binary: $Name"
    }
    return $false
}

function Resolve-SignTool {
    if ($env:SIGNTOOL_PATH) { return (Get-Item -LiteralPath $env:SIGNTOOL_PATH -ErrorAction Stop).FullName }
    $sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
    $tool = Get-ChildItem -LiteralPath $sdk -Directory | Where-Object Name -match '^\d+(\.\d+){3}$' |
        Sort-Object { [version]$_.Name } -Descending | ForEach-Object {
            $candidate = Join-Path $_.FullName 'x64\signtool.exe'
            if ([IO.File]::Exists($candidate)) { $candidate }
        } | Select-Object -First 1
    if (!$tool) { throw 'Install Windows SDK Signing Tools (x64) or configure SIGNTOOL_PATH.' }
    return $tool
}

function Assert-ReleaseSignature([string]$File, [string]$Publisher, [string]$Pin, [switch]$Vendor) {
    # Treat warnings (exit 2, e.g. missing timestamp) as failures too.
    $options = @('verify', '/pa', '/tw')
    if (!$Vendor) { $options += '/all' }
    $report = & $signTool @options $File
    if ($LASTEXITCODE -ne 0) { throw "SignTool verification failed ($LASTEXITCODE): $File" }
    if (!$Vendor -and !($report -match '^\s*0\s+sha256\s+RFC3161\s*$')) {
        throw "Expected a SHA-256 Authenticode signature with an RFC 3161 timestamp (use SDK 10.0.26100 or later): $File"
    }
    $signature = Get-AuthenticodeSignature -LiteralPath $File
    $leaf = $signature.SignerCertificate
    if ($signature.Status -ne 'Valid' -or $signature.SignatureType -ne 'Authenticode' -or
        !$leaf -or !$signature.TimeStamperCertificate -or $leaf.Subject -eq $leaf.Issuer) {
        throw "Not a valid, timestamped, CA-issued embedded signature: $File ($($signature.Status))"
    }
    $name = $leaf.GetNameInfo('SimpleName', $false)
    if ($name -ine $Publisher -or ($Pin -and $leaf.Thumbprint -ine $Pin)) {
        throw "Unexpected signer '$name' ($($leaf.Thumbprint)) for $File; expected $Publisher ($Pin)."
    }
    if (!$Vendor -and $leaf.PublicKey.Oid.Value -ne '1.2.840.113549.1.1.1') {
        throw "Smart App Control requires an RSA code-signing certificate: $File"
    }
    Write-Host "Verified $File -- $name [$($leaf.Thumbprint)]"
    return $leaf.Thumbprint
}
