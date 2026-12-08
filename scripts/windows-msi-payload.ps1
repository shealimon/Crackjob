# Inspect the cabinet AND Binary table without installing the MSI or executing
# any custom actions. dark -xo exports raw tables (not a lossy WiX decompile).
function Assert-MsiPayload([string]$Msi, [string]$Pin, [string]$ExpectedHostHash, [string]$ExportHost) {
    $dark = if ($env:WIX_DARK_PATH) { $env:WIX_DARK_PATH } else {
        Join-Path $env:LOCALAPPDATA 'tauri\WixTools314\dark.exe'
    }
    if (![IO.File]::Exists($dark)) { throw 'WiX 3 dark.exe not found in Tauri cache; set WIX_DARK_PATH.' }
    $temp = [IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))).FullName
    try {
        $inventory = Join-Path $temp 'package.wixout'
        & $dark -nologo -wx -xo -x $temp $Msi -o $inventory | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "Cannot extract release MSI: $Msi" }
        [xml]$xml = [IO.File]::ReadAllText($inventory)
        $ns = [Xml.XmlNamespaceManager]::new($xml.NameTable)
        $ns.AddNamespace('w', 'http://schemas.microsoft.com/wix/2006/objects')
        function Rows([string]$table) { $xml.SelectNodes("/*/w:table[@name='$table']/w:row", $ns) }
        $props = @{}
        foreach ($row in (Rows 'Property')) { $props[$row.field[0]] = $row.field[1] }
        $platform = (Rows '_SummaryInformation' | Where-Object { $_.field[0] -eq '7' }).field[1]
        if ($platform -notlike 'x64;*' -or $props.ProductVersion -ne $config.version -or
            $props.ProductName -ne $config.productName -or $props.Manufacturer -ne $config.bundle.publisher -or
            [guid]$props.UpgradeCode -ne [guid]$config.bundle.windows.wix.upgradeCode) {
            throw "Wrong MSI platform, version, product, manufacturer or upgrade family: $Msi"
        }
        foreach ($row in (Rows 'Media')) {
            if ($row.field[3] -notlike '#*') { throw 'Expected a self-contained MSI with embedded cabinets.' }
        }
        $actions = @{}
        foreach ($row in (Rows 'CustomAction')) { $actions[$row.field[0]] = $row.field[2] }
        if ($actions['LaunchApplication'] -ne 'Path' -or
            $actions['InvokeBootstrapper'] -ne 'MicrosoftEdgeWebview2Setup.exe' -or
            $actions.ContainsKey('DownloadAndInvokeBootstrapper')) {
            throw 'Unexpected MSI launch target or unverified install-time download.'
        }
        if (!(Rows 'InstallExecuteSequence' | Where-Object { $_.field[0] -eq 'RemoveExistingProducts' })) {
            throw 'MSI lacks execute-sequence removal of previous product versions.'
        }
        $vendors = @{
            WixUIWixca = 'WiX Toolset (.NET Foundation)'
            'MicrosoftEdgeWebview2Setup.exe' = 'Microsoft Corporation'
        }
        $seenVendors = @()
        $hostPath = $null
        foreach ($table in 'Binary', 'File') {
            foreach ($row in (Rows $table)) {
                $id = $row.field[0]
                $name = if ($table -eq 'File') { ($row.field[2] -split '\|')[-1] } else { $id }
                $file = Join-Path $temp "$table\$id"
                if (![IO.File]::Exists($file)) { throw "Missing $table payload: $name" }
                if ($table -eq 'File' -and $id -eq 'Path') {
                    $info = [Diagnostics.FileVersionInfo]::GetVersionInfo($file)
                    if ($name -ne "$($config.mainBinaryName).exe" -or $info.OriginalFilename -ne $name -or
                        $info.ProductName -ne $config.productName -or $info.FileDescription -ne $config.bundle.shortDescription -or
                        $info.CompanyName -ne $config.bundle.publisher -or $info.LegalCopyright -ne $config.bundle.copyright -or
                        $info.FileVersion -ne $config.version -or $info.ProductVersion -ne $config.version) {
                        throw "Incorrect Windows version resources or launch target: $name"
                    }
                    $hostPath = $file
                }
                if ($table -eq 'Binary' -and $vendors.ContainsKey($id)) {
                    $null = Assert-ReleaseSignature $file $vendors[$id] '' -Vendor
                    $seenVendors += $id
                } elseif (Test-SigningCandidate $file $name) {
                    $null = Assert-ReleaseSignature $file $publisher $Pin
                }
            }
        }
        if (!$hostPath -or $seenVendors -notcontains 'MicrosoftEdgeWebview2Setup.exe') {
            throw 'Missing ServiceHost or verified embedded WebView2 prerequisite.'
        }
        $hash = (Get-FileHash -LiteralPath $hostPath).Hash
        if ($ExpectedHostHash -and $hash -ne $ExpectedHostHash) { throw 'Packaged ServiceHost differs from the signed build input.' }
        Write-Host "Packaged ServiceHost.exe SHA256: $hash"
        if ($ExportHost) { [IO.File]::Copy($hostPath, $ExportHost, $true) }
    } finally { [IO.Directory]::Delete($temp, $true) }
}
