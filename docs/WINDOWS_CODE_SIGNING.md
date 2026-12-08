# Windows release signing

The public Windows artifact is the x64 WiX MSI. Sign the application **before** WiX compresses it, then sign the MSI. Signing only the download does not identify the publisher of the EXE Windows actually launches.

## What ships and what was blocked

- The website is a separate Next.js application. Its download link in `website/src/lib/constants.ts` points to a versioned static MSI in `website/public/downloads`. Website server-side native modules are not Windows installer inputs.
- The desktop frontend (React/TypeScript/Vite) is built into a Tauri 2 Rust/MSVC GUI application using the system WebView2 runtime. Cargo's `desktop` entry point calls `desktop_lib::run()`; Tauri names the release executable `ServiceHost.exe`. Audio, hotkeys, overlay, screenshot and session operations run inside the application. This is **not** Microsoft's `svchost.exe` or a Service Control Manager service.
- The MSI `File` row `Path`, Start Menu target and finish-dialog launch action refer to that executable. Default location: `C:\Program Files\Host Process for Crackjob Services\ServiceHost.exe`. There is no separate app service, updater plugin, updater executable or generated CrackJob uninstaller. Windows Installer handles repair/removal (`msiexec /x`). The update is a new MSI from the website. `desktop_lib` can also produce a Cargo cdylib; that and compiler/dependency DLLs under `target` are not installed.
- **Confirmed on 1.0.2:** the website MSI and installed EXE were `NotSigned`. The EXE extracted from the MSI and the installed EXE had identical SHA-256 `AC909177DAD0D08F42001843F8F2FD81BD00FC36E71F2FDC5E80AC7DEEFB593F`. It was packaged unsigned, not generated or altered on this machine during installation. The previous optional signing step only operated on the outer MSI, with a stale-artifact fallback. The `CrackJob` CompanyName/Manufacturer strings were present but are not proof of identity.
- The MSI has executable content **outside** the File table: WiX's `WixUIWixca` custom-action DLL. It had a valid WiX Toolset signature. The old MSI could also download and launch Microsoft's WebView2 bootstrapper. New releases embed the bootstrapper, verify its Microsoft signature before release, and still let it install the Evergreen runtime when needed. Microsoft supplies/signs the WebView2 processes. Neither vendor's shipped code should be re-signed as CrackJob's.
- The legacy MSI used detect-only upgrade authoring and had no `RemoveExistingProducts` action. A UI cleanup fragment alone cannot ensure replacement in unattended installs. The new MSI retains its product name, per-machine location and upgrade GUID, and uses an MSI transactional major upgrade; it can replace same-version rebuilds and rejects downgrades. Release with a **higher version** than any public unsigned build.

Unknown code can be blocked if Microsoft cannot establish trust from reputation or a trusted signature. The observed signatures explain the missing publisher, not Microsoft's private reputation verdict. [Smart App Control](https://learn.microsoft.com/windows/apps/develop/smart-app-control/overview) is a Windows 11 feature. Windows 10 SmartScreen, enterprise App Control policies, antivirus and UAC are separate. A valid signature **does not guarantee approval** by any of them.

## Provision the release identity once

1. Obtain a **publicly trusted RSA Authenticode code-signing certificate** with the Code Signing EKU from a public CA in Microsoft's trusted root program. Complete the CA's identity validation for the actual publisher. A TLS certificate, self-signed certificate or locally installed test root is not a substitute. See [Microsoft's signing guidance](https://learn.microsoft.com/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control).
2. Prefer a non-exportable hardware token, HSM or managed signing provider with a Windows CSP/KSP integration. Install its middleware and public certificate/chain; grant the release account access to the key. Test that the account can sign non-interactively in CI. A key vault URL without a compatible provider is not a Windows certificate store key.
3. Use a Windows x64 release machine with standard public trust roots, revocation checking/network access, Windows PowerShell 5.1, x64 Windows SDK Signing Tools **10.0.26100 or newer**, Node 22, Rust MSVC and the C++ build tools. Tauri obtains its WiX 3.14 tools on first bundle. `SIGNTOOL_PATH` and `WIX_DARK_PATH` can designate trusted, pre-provisioned tool files.
4. Pin the **leaf** certificate. Its thumbprint selects the key; it does not select SHA-1 for the file signature. Default expected certificate simple name and configured product manufacturer are `CrackJob`. If the CA issues to a different verified legal name for this business, explicitly configure that exact publisher name after checking the certificate. Do not invent a company name or change MSI identity to silence a mismatch. Preserve public trust roots on the signing/test machines.

Set process-scoped variables in the release shell or protected CI environment, not in application configuration or frontend `.env` files:

```powershell
$env:WINDOWS_CODE_SIGNING_CERT_THUMBPRINT = '<40 hex digits from the issued leaf>'
$env:WINDOWS_CODE_SIGNING_STORE = 'CurrentUser'   # or LocalMachine, Personal (My) store
# Optional, only if different from the configured bundle publisher:
# $env:WINDOWS_CODE_SIGNING_PUBLISHER = '<verified CA-issued legal name>'
$env:WINDOWS_TIMESTAMP_SERVER = 'http://timestamp.digicert.com'
.\scripts\sign-windows.ps1 -Preflight
```

The timestamp service must support RFC 3161 and SHA-256. Select a different CA-supported endpoint via `WINDOWS_TIMESTAMP_SERVER` if needed. The timestamp token itself is signed. For a CA/provider that permits an existing encrypted PFX, inject `WINDOWS_CODE_SIGNING_CERT_PATH` (absolute file path outside the repo) and `WINDOWS_CODE_SIGNING_CERT_PASSWORD` using the secret manager. A configured thumbprint must also match the PFX. The script opens the PFX with a temporary user key, uses Windows Authenticode signing with SHA-256, then `signtool timestamp /tr ... /td SHA256`; it does not pass the password on a command line. In store mode SignTool signs and timestamps in one operation. Use an isolated release account and remove temporary secret mounts when the job ends.

Legacy inputs `CRACK_CODE_SIGN_THUMBPRINT`, `CRACK_CODE_SIGN_PFX`, `CRACK_CODE_SIGN_PFX_PASSWORD` and `CRACK_CODE_SIGN_TIMESTAMP_URL` remain fallbacks. There is **no** optional-signing release flag. Never commit certificates, print environment dumps, enable secret tracing, or put signing credentials into `VITE_*` / `NEXT_PUBLIC_*`.

## Build, verify, publish

From `desktop`, run `npm ci` and `npm run tauri:build`. To keep the current version after publishing use `npm run tauri:build -- --no-bump`. `npm run tauri dev` does not need a production certificate.

1. Preflight checks identity, RSA key, Code Signing EKU, private-key association and trust. Vite builds the frontend; Cargo builds the host. Tauri embeds product/company/description, file and product version, copyright and `OriginalFilename`. Version sources are `tauri.conf.json`, Cargo and npm manifests/locks; the existing bump script advances them after successful publication.
2. The Tauri Windows `signCommand` runs `scripts/sign-windows.ps1` **after Tauri's per-bundle EXE patch** and before WiX packaging. It is also used for Tauri's binary/sidecar/resource signing calls and tool-local WiX extension copies. The store signer requests `/fd SHA256 /tr … /td SHA256`. Every result is verified against the expected leaf, publisher, Windows trust policy and timestamp. Never edit signed resources afterwards.
3. WiX builds the MSI. Before signing it, the same hook uses WiX `dark -xo -x` to extract cabinet files and Binary table streams without executing the installer. It checks product/version/upgrade family/x64, host metadata, every application PE (including unusual extensions), known vendor publishers, and the packaged host's SHA-256 against the **still-signed** build input. An unsigned, unexpected or missing component blocks release. For new application PE resources not automatically recognized by Tauri, sign their **distribution staging copy** before bundling (commands below); the final audit will reject an unsigned copy. Never sign arbitrary dependencies indiscriminately.
4. The hook signs and verifies the MSI and records its exact path and SHA-256 for this invocation. The publish script re-verifies the MSI and extracted binaries. It promotes byte-identical copies, switches the website link, retires old downloads, and only then may the wrapper bump the version. There is no “latest MSI in a folder” fallback. Re-run a failed build after correcting the cause.
5. Local outputs: `desktop/src-tauri/target/release/bundle/msi/CrackJobSetup-x64-<version>.msi`, `…/bundle/signed/<version>/ServiceHost.exe` (exported from the verified MSI), and the corresponding website MSI. Tauri restores a **compiler intermediate** under `target/release` after bundling; **do not distribute that EXE**, `deps`, `build`, or the whole `target` tree. Use the verified artifacts only.

For individual application inputs, a clean staging tree, or independent verification (from repo root):

```powershell
.\scripts\sign-windows.ps1 -Path 'D:\release-staging\ServiceHost.exe'
.\scripts\sign-windows.ps1 -Path 'D:\release-staging\helper.dll'
.\scripts\sign-windows.ps1 -Path 'D:\release-staging'        # recursive PE discovery; MSIs last
.\scripts\sign-windows.ps1 -Path $msi                        # current product/version MSI only
.\scripts\sign-windows.ps1 -VerifyOnly -Path $msi
.\scripts\sign-windows.ps1 -VerifyOnly -Path $installedExe
Get-AuthenticodeSignature -LiteralPath $installedExe | Format-List Status,SignerCertificate,TimeStamperCertificate
Get-FileHash -Algorithm SHA256 -LiteralPath $installedExe
```

For MSI verification use the matching release checkout and WiX cache. Verification needs **no private key**; configure the public thumbprint for independent pinning. For ad-hoc diagnosis of an older version, `signtool verify /pa /all /tw /v <file>` checks trust and timestamp without requiring the current version metadata.

## GitHub Actions

`.github/workflows/windows-release.yml` is manual, main-only, and calls the same release command with `--no-bump` and Cargo `--locked`. Configure a dedicated self-hosted Windows x64 runner labeled `windows-signing`, with the provider/key accessible to the runner account. Restrict its runner group and the `windows-release` environment to trusted release code/branches. Configure the thumbprint as the environment secret of the same name; configure store, legal publisher and timestamp override as environment variables in GitHub. Do not give pull-request jobs access to the signing runner.

The job uploads **only this version's** verified MSI and extracted host; it does not deploy the site, push a commit, or advance versions. Promote that exact MSI and matching website filename together after acceptance testing. Remove the old unsigned downloads from the deployed site/CDN when replacing them.

## Acceptance checklist (release engineer)

- [ ] Run `.\scripts\test-windows-signing.ps1` on the release toolchain. Build the production release. Archive the version, commit, EXE/MSI SHA-256s, signer thumbprint, timestamp and verification log.
- [ ] On a clean, fully updated Windows 11 VM confirm **Windows Security → App & browser control → Smart App Control = On** (not Evaluation). Do not alter protection or install a private root. Download the actual MSI through the website so browser reputation checks and download-origin metadata are exercised. Check its hash, publisher and timestamp before opening it.
- [ ] Install through the wizard as a normal user with normal elevation. Test both a machine with WebView2 and one needing the bootstrapper. Check completion launch, Start Menu launch and actual process image path. Compare the installed EXE with `bundle/signed/<version>/ServiceHost.exe` by SHA-256. Verify every installed application PE with `-VerifyOnly -Path <install directory>`. Confirm WebView2 children come from the Microsoft runtime, and no unsigned extra program starts.
- [ ] Smoke-test login, session reset as designed, audio/transcription, overlay, hotkeys, screenshot and hide/show. There is no CrackJob background service to start. Confirm app shutdown and relaunch.
- [ ] From a snapshot with the last unsigned public version already installed, install the new version, both interactively and in a separate run with `msiexec /i "<new.msi>" /qn /norestart /L*v "<log>"`. Test with the old app running. Check for a single product registration/working shortcut, the expected signed EXE hash and no old executable being launched. Exercise repair/reinstall, a subsequent signed-version upgrade, and rollback on interrupted installation. Reboot if Windows Installer requires it before comparing running images.
- [ ] Uninstall from Settings and via the MSI uninstaller shortcut; verify the app, shortcuts and product registration are removed. Repeat installation/launch/update/uninstall on supported Windows 10 using SmartScreen/Defender with their normal settings (**not** a SAC test).
- [ ] Record OS build, protection state, installer log, actual image paths/hashes, and pass/fail for each scenario. Do not treat successful signing or a successful CI build as a clean-VM test result.

## Troubleshooting

- **Unknown publisher:** inspect both the downloaded MSI and installed EXE, not CompanyName in Properties → Details. Compare with release hashes and check shortcuts, old install directories, cached downloads/CDN, and any pending reboot. Replace the old build via the verified upgrade.
- **Signer/preflight failure:** check Personal store and user vs machine scope under the actual runner identity, exact leaf/public name, expiry, RSA/EKU, intermediate chain, revocation connectivity, and KSP/token authorization. A thumbprint alone does not grant key access. On renewal change the pin deliberately. Do not trust a new root just to make verification pass.
- **Timestamp/verification failure:** confirm a current SDK, clock, TSA/proxy/firewall, revocation service availability and RFC 3161 support. Retry after remediation. An untimestamped signature or a SignTool warning is not a successful release.
- **Payload mismatch:** check Tauri/WiX hooks, native resources, architecture, version sources and binary modifications after signing. Compare the extracted `File\Path`, not the restored Cargo intermediate. An outer signature does not fix a bad payload. Do not suppress a new third-party identity failure; establish provenance and update the narrow vendor mapping if the supplier really changed.
- **Windows still blocks a verified file:** collect the exact hash and Windows CodeIntegrity/Operational and Defender events. Distinguish SAC from SmartScreen and enterprise policy. Investigate with the CA, enterprise administrator or [Microsoft file submission](https://www.microsoft.com/wdsi/filesubmission). Do not ask customers to disable security.

## Implementation verification (1.0.3)

The locked Rust release build completed on Windows. The compiled EXE had all seven expected version-resource fields, including `OriginalFilename=ServiceHost.exe`. A disposable, unpublished x64 MSI built with the actual template contained the expected host, Microsoft bootstrapper, WiX UI DLL and native upgrade action. The vendor signatures were valid. A real Microsoft-signed SDK MSI and an SDK PE passed Authenticode verification; the existing unsigned public MSI, wrong signer/pin, damaged PE and a tampered signed file were rejected. Both the release wrapper and the Tauri signing hook failed without credentials; no download or version bump occurred.

No production publisher key was configured. The local machine reported SAC **Off**; its policy was not changed. No signed CrackJob release, live signing-provider test, install/upgrade/uninstall acceptance, CI execution or clean Windows 11 SAC pass is claimed by these results. Complete the checklist above with the actual release key before deployment.

## Optional MSIX / Store

The UI is a full-trust desktop application without an SCM service, so an MSIX pilot is plausible. It is **not** a drop-in replacement: MSIX owns install location, registration, updates and removal; it cannot simply run the WiX upgrade/session custom actions or install a WebView2 prerequisite from inside the package. Stage the signed production host, declare an appropriate desktop/full-trust manifest, provision the runtime separately and map package identity/publisher to the assigned Store identity (or the trusted MSIX certificate for sideloading). Test token storage, WebView2 user data, audio/capture, global shortcuts, single-instance behavior and MSI-to-MSIX coexistence/migration. Keep the existing MSI channel until those tests and Store policy review pass.
