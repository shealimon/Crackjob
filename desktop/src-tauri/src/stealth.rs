use serde::Serialize;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU64, Ordering};
use std::sync::{LazyLock, Mutex};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

#[cfg(windows)]
static AFFINITY_FAILURE_LOGGED: LazyLock<Mutex<HashSet<String>>> =
    LazyLock::new(|| Mutex::new(HashSet::new()));

/// When entire-screen share is active: hide the *system* cursor over Crack
/// windows so Meet/share does not show a floating pointer over "empty" space
/// (WDA already omits the window pixels). Local UI draws its own cursor.
static HIDE_CURSOR_FOR_SHARE: AtomicBool = AtomicBool::new(false);

/// Bumped when a new file picker opens so an older watcher does not
/// restore always-on-top on top of the newer dialog.
#[cfg(windows)]
static FILE_DIALOG_GENERATION: AtomicU64 = AtomicU64::new(0);

/// Hidden owner so Win+D (Show Desktop) skips main and overlay.
/// Show/hide of the app stays Ctrl+B (DWM cloak).
#[cfg(windows)]
static SHOW_DESKTOP_OWNER: AtomicIsize = AtomicIsize::new(0);

/// Login paints a normal opaque window. Toolbar and overlay stay clear for glass.
static MAIN_HOST_OPAQUE: AtomicBool = AtomicBool::new(false);

pub fn set_main_host_opaque(opaque: bool) {
    MAIN_HOST_OPAQUE.store(opaque, Ordering::SeqCst);
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StealthStatus {
    pub supports_audio: bool,
    pub invisible_in_dock: bool,
    pub invisible_to_screen_share: bool,
    pub invisible_to_tray: bool,
    pub invisible_to_activity_monitor: bool,
    pub click_through: bool,
    pub undetectable_by_browser: bool,
    pub all_active: bool,
    pub platform: String,
    pub capture_protected_windows: u32,
    pub audio_capturing: bool,
    /// System cursor hidden over app; frontend shows local-only cursor.
    pub local_cursor_active: bool,
}

#[cfg(windows)]
fn hwnd_of(window: &WebviewWindow) -> Result<windows::Win32::Foundation::HWND, String> {
    window.hwnd().map_err(|e| format!("hwnd: {e}"))
}

/// Change outer size without moving the window. Tauri `set_size` shifts the
/// top-left by a few pixels on Windows, which was dragging the output window.
#[cfg(windows)]
pub fn resize_outer_keep_origin(
    window: &WebviewWindow,
    width: i32,
    height: i32,
) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOZORDER,
    };

    let hwnd = affinity_target(hwnd_of(window)?);
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND::default()),
            0,
            0,
            width.max(1),
            height.max(1),
            SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }
    Ok(())
}

#[cfg(windows)]
fn affinity_target(hwnd: windows::Win32::Foundation::HWND) -> windows::Win32::Foundation::HWND {
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};

    let root = unsafe { GetAncestor(hwnd, GA_ROOT) };
    if root == windows::Win32::Foundation::HWND::default() {
        hwnd
    } else {
        root
    }
}

#[cfg(windows)]
fn read_display_affinity(hwnd: windows::Win32::Foundation::HWND) -> Option<u32> {
    use windows::Win32::UI::WindowsAndMessaging::GetWindowDisplayAffinity;

    let target = affinity_target(hwnd);
    let mut affinity = 0u32;
    unsafe {
        GetWindowDisplayAffinity(target, &mut affinity)
            .ok()
            .map(|_| affinity)
    }
}

#[cfg(windows)]
fn is_capture_excluded(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWINDOWATTRIBUTE};
    use windows::Win32::UI::WindowsAndMessaging::WDA_EXCLUDEFROMCAPTURE;

    const DWMWA_EXCLUDED_FROM_CAPTURE: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(18);

    let target = affinity_target(hwnd);
    // Only EXCLUDEFROMCAPTURE counts. WDA_MONITOR paints a black rectangle in
    // Meet/Chrome share — that is NOT the product behavior we want.
    if read_display_affinity(target) == Some(WDA_EXCLUDEFROMCAPTURE.0) {
        return true;
    }

    let mut excluded: i32 = 0;
    unsafe {
        DwmGetWindowAttribute(
            target,
            DWMWA_EXCLUDED_FROM_CAPTURE,
            &mut excluded as *mut _ as *mut _,
            std::mem::size_of::<i32>() as u32,
        )
        .is_ok()
            && excluded != 0
    }
}

/// If affinity fell back to WDA_MONITOR (black box in share), clear and set EXCLUDE.
#[cfg(windows)]
fn fix_monitor_affinity(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_MONITOR, WDA_NONE,
    };

    let target = affinity_target(hwnd);
    let Some(affinity) = read_display_affinity(target) else {
        return false;
    };
    if affinity == WDA_EXCLUDEFROMCAPTURE.0 {
        return true;
    }
    if affinity == WDA_MONITOR.0 || affinity != 0 {
        eprintln!(
            "[stealth] fixing bad display affinity 0x{affinity:x} → WDA_EXCLUDEFROMCAPTURE"
        );
        unsafe {
            let _ = SetWindowDisplayAffinity(target, WDA_NONE);
            let _ = SetWindowDisplayAffinity(target, WDA_EXCLUDEFROMCAPTURE);
        }
    }
    is_capture_excluded(target)
}

#[cfg(windows)]
fn strip_styles_blocking_wda(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_EX_LAYERED,
        WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    // These styles commonly make SetWindowDisplayAffinity return error 8.
    // WS_EX_TOOLWINDOW is stripped only for that first call. Callers must
    // restore it with mark_task_manager_background — leaving it off puts the
    // process under Task Manager → Apps instead of Background processes.
    const BLOCKING: u32 = WS_EX_LAYERED.0
        | WS_EX_TRANSPARENT.0
        | WS_EX_NOREDIRECTIONBITMAP.0
        | WS_EX_TOOLWINDOW.0;

    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let cleaned = ex & !BLOCKING;
        if cleaned != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, cleaned as isize);
            let _ = SetWindowPos(
                hwnd,
                Some(HWND::default()),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
        }
        let ex_after = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        static STRIP_LOGGED: std::sync::atomic::AtomicBool =
            std::sync::atomic::AtomicBool::new(false);
        if !STRIP_LOGGED.swap(true, std::sync::atomic::Ordering::SeqCst) {
            eprintln!(
                "[stealth] WDA style strip: before=0x{ex:x} after=0x{ex_after:x}"
            );
        }
    }
}

/// Visible top-level windows without WS_EX_TOOLWINDOW land in Task Manager → Apps.
/// Tool windows are grouped as Background processes. No SetWindowPos: a frame
/// refresh flickers the local UI, and Task Manager reads GWL_EXSTYLE directly.
#[cfg(windows)]
fn mark_task_manager_background(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    let target = affinity_target(hwnd);
    if target == HWND::default() {
        return;
    }
    unsafe {
        let style = GetWindowLongPtrW(target, GWL_EXSTYLE) as u32;
        let next = (style | WS_EX_TOOLWINDOW.0) & !WS_EX_APPWINDOW.0;
        if next == style {
            return;
        }
        SetWindowLongPtrW(target, GWL_EXSTYLE, next as isize);
        static LOGGED: std::sync::atomic::AtomicBool =
            std::sync::atomic::AtomicBool::new(false);
        if !LOGGED.swap(true, std::sync::atomic::Ordering::SeqCst) {
            eprintln!(
                "[stealth] task manager group: background process (ex_style=0x{next:x})"
            );
        }
    }
}

#[cfg(windows)]
fn reassert_affinity_only(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE,
    };

    let target = affinity_target(hwnd);
    if is_capture_excluded(target) {
        return true;
    }
    let ok = unsafe { SetWindowDisplayAffinity(target, WDA_EXCLUDEFROMCAPTURE).is_ok() };
    ok && is_capture_excluded(target)
}

#[cfg(windows)]
fn apply_affinity_to_hwnd(hwnd: windows::Win32::Foundation::HWND) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowDisplayAffinity, SetWindowLongPtrW, GWL_EXSTYLE,
        WDA_EXCLUDEFROMCAPTURE, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    let target = affinity_target(hwnd);
    if target == HWND::default() {
        return Err("invalid hwnd".into());
    }

    if is_capture_excluded(target) {
        mark_task_manager_background(target);
        return Ok(());
    }

    let _ = apply_dwm_capture_exclusion(target);
    if is_capture_excluded(target) {
        mark_task_manager_background(target);
        return Ok(());
    }

    // Soft path first — no style strip / SetWindowPos (those flicker the local UI).
    if reassert_affinity_only(target) {
        mark_task_manager_background(target);
        return Ok(());
    }

    // Hard path only when affinity is missing (startup / after style breakage).
    strip_styles_blocking_wda(target);

    match unsafe { SetWindowDisplayAffinity(target, WDA_EXCLUDEFROMCAPTURE) } {
        Ok(()) => {}
        Err(e) => {
            let ex_now = unsafe { GetWindowLongPtrW(target, GWL_EXSTYLE) as u32 };
            return Err(format!(
                "SetWindowDisplayAffinity failed ({e}, ex_style=0x{ex_now:x})"
            ));
        }
    }

    unsafe {
        let style = GetWindowLongPtrW(target, GWL_EXSTYLE) as u32;
        let disguised = (style | WS_EX_TOOLWINDOW.0) & !WS_EX_APPWINDOW.0;
        SetWindowLongPtrW(target, GWL_EXSTYLE, disguised as isize);
        let _ = SetWindowDisplayAffinity(target, WDA_EXCLUDEFROMCAPTURE);
    }

    if is_capture_excluded(target) {
        static SUCCESS_LOGGED: std::sync::atomic::AtomicBool =
            std::sync::atomic::AtomicBool::new(false);
        if !SUCCESS_LOGGED.swap(true, std::sync::atomic::Ordering::SeqCst) {
            eprintln!(
                "[stealth] WDA_EXCLUDEFROMCAPTURE active — local UI visible, hidden from share"
            );
        }
        mark_task_manager_background(target);
        Ok(())
    } else if fix_monitor_affinity(target) {
        mark_task_manager_background(target);
        Ok(())
    } else {
        Err(format!(
            "WDA not verified (affinity={:?}, ex_style=0x{:x})",
            read_display_affinity(target),
            unsafe { GetWindowLongPtrW(target, GWL_EXSTYLE) as u32 }
        ))
    }
}

#[cfg(windows)]
fn apply_dwm_capture_exclusion(hwnd: windows::Win32::Foundation::HWND) -> Result<(), String> {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};

    // Win11 22H2+ (not available on 22000 → E_INVALIDARG).
    const DWMWA_EXCLUDED_FROM_CAPTURE: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(18);

    let target = affinity_target(hwnd);
    // DWM expects a BOOL (4-byte).
    let mut exclude: i32 = 1;
    unsafe {
        DwmSetWindowAttribute(
            target,
            DWMWA_EXCLUDED_FROM_CAPTURE,
            &mut exclude as *mut _ as *const _,
            std::mem::size_of::<i32>() as u32,
        )
        .map_err(|e| format!("DWMWA_EXCLUDED_FROM_CAPTURE failed: {e}"))
    }
}

#[cfg(windows)]
fn clear_dwm_capture_exclusion(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};

    const DWMWA_EXCLUDED_FROM_CAPTURE: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(18);

    let target = affinity_target(hwnd);
    let mut exclude: i32 = 0;
    unsafe {
        let _ = DwmSetWindowAttribute(
            target,
            DWMWA_EXCLUDED_FROM_CAPTURE,
            &mut exclude as *mut _ as *const _,
            std::mem::size_of::<i32>() as u32,
        );
    }
}

#[cfg(windows)]
fn refresh_webview_transparency(window: &WebviewWindow) {
    let opaque = window.label() == "main" && MAIN_HOST_OPAQUE.load(Ordering::SeqCst);
    let _ = window.with_webview(move |webview| {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            COREWEBVIEW2_COLOR, ICoreWebView2Controller2,
        };
        use windows::core::Interface;

        unsafe {
            let Ok(controller) = webview.controller().cast::<ICoreWebView2Controller2>() else {
                return;
            };
            // Login: opaque #161412. Glass host: A=0 so panels show the desktop.
            let color = if opaque {
                COREWEBVIEW2_COLOR {
                    R: 0x16,
                    G: 0x14,
                    B: 0x12,
                    A: 255,
                }
            } else {
                COREWEBVIEW2_COLOR {
                    R: 0,
                    G: 0,
                    B: 0,
                    A: 0,
                }
            };
            let _ = controller.SetDefaultBackgroundColor(color);
        }
    });
}

pub fn apply_webview_background(window: &WebviewWindow) {
    refresh_webview_transparency(window);
}

#[cfg(not(windows))]
fn refresh_webview_transparency(_window: &WebviewWindow) {}

/// Exclude windows from screen-share capture while keeping them visible locally.
/// Default ON (product requirement). Set `CRACK_ALLOW_CAPTURE=1` to disable
/// (e.g. so Cursor/`tauri dev` screenshots can see the UI).
fn capture_exclusion_enabled() -> bool {
    !std::env::var_os("CRACK_ALLOW_CAPTURE").is_some_and(|v| v == "1")
}

#[cfg(windows)]
fn clear_affinity_on_hwnd(hwnd: windows::Win32::Foundation::HWND) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_NONE,
    };

    let target = affinity_target(hwnd);
    clear_dwm_capture_exclusion(hwnd);
    unsafe {
        SetWindowDisplayAffinity(target, WDA_NONE)
            .map_err(|e| format!("clear WDA failed: {e}"))?;
        if target != hwnd {
            let _ = SetWindowDisplayAffinity(hwnd, WDA_NONE);
        }
    }
    Ok(())
}

#[cfg(windows)]
fn protect_hwnd_tree(hwnd: windows::Win32::Foundation::HWND) -> Result<(), String> {
    let root = affinity_target(hwnd);
    match apply_affinity_to_hwnd(root) {
        Ok(()) => Ok(()),
        Err(root_err) if root != hwnd => {
            apply_affinity_to_hwnd(hwnd).map_err(|e| format!("{root_err}; hwnd retry: {e}"))
        }
        Err(e) => Err(e),
    }
}

/// Apply capture exclusion to every top-level window owned by this process.
#[cfg(windows)]
fn protect_process_top_level_windows() {
    use windows::Win32::Foundation::{LPARAM, HWND};
    use windows::Win32::System::Threading::GetCurrentProcessId;
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible,
    };

    struct Scan {
        pid: u32,
    }

    unsafe extern "system" fn each(
        hwnd: HWND,
        lparam: LPARAM,
    ) -> windows_core::BOOL {
        let scan = &*(lparam.0 as *const Scan);
        unsafe {
            let mut window_pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut window_pid));
            if window_pid == scan.pid && IsWindowVisible(hwnd).as_bool() {
                let _ = apply_affinity_to_hwnd(hwnd);
            }
        }
        windows_core::BOOL::from(true)
    }

    let scan = Scan {
        pid: unsafe { GetCurrentProcessId() },
    };
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&scan as *const _ as isize));
    }
}

#[cfg(not(windows))]
fn protect_process_top_level_windows() {}

/// Clear WDA / contentProtected so the window appears in system screenshots.
pub fn clear_capture_exclusion(window: &WebviewWindow) -> Result<(), String> {
    #[cfg(windows)]
    {
        if let Ok(hwnd) = hwnd_of(window) {
            clear_affinity_on_hwnd(hwnd)?;
        }
    }
    let _ = window.set_content_protected(false);
    refresh_webview_transparency(window);
    Ok(())
}

/// Visible locally, omitted from entire-screen / screen-share capture (WDA).
/// Disabled only when `CRACK_ALLOW_CAPTURE=1`.
pub fn apply_capture_exclusion(window: &WebviewWindow) -> Result<(), String> {
    if !capture_exclusion_enabled() {
        return clear_capture_exclusion(window);
    }

    let mut wda_ok = true;
    #[cfg(windows)]
    {
        if let Ok(hwnd) = hwnd_of(window) {
            if let Err(error) = protect_hwnd_tree(hwnd) {
                wda_ok = false;
                log_affinity_failure_once(window.label(), &error);
            }
        }
    }

    let content_ok = window.set_content_protected(true).is_ok();

    #[cfg(windows)]
    {
        if let Ok(hwnd) = hwnd_of(window) {
            if let Err(error) = protect_hwnd_tree(hwnd) {
                wda_ok = false;
                log_affinity_failure_once(window.label(), &error);
            }
        }
    }

    if wda_ok || content_ok {
        Ok(())
    } else {
        Err("capture exclusion unavailable (WDA and contentProtected both failed)".into())
    }
}

#[cfg(windows)]
fn log_affinity_failure_once(label: &str, error: &str) {
    let mut logged = AFFINITY_FAILURE_LOGGED.lock().unwrap_or_else(|e| e.into_inner());
    if logged.insert(label.to_string()) {
        eprintln!("[stealth] exclude '{label}' failed: {error}");
    }
}

/// Soft reinforce: SetWindowDisplayAffinity only — no style strip (no local flicker).
pub fn reassert_capture_exclusion(app: &AppHandle) {
    if !capture_exclusion_enabled() {
        return;
    }
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        let _ = window.set_content_protected(true);
        #[cfg(windows)]
        {
            if let Ok(hwnd) = hwnd_of(&window) {
                if !fix_monitor_affinity(hwnd) {
                    let _ = reassert_affinity_only(hwnd);
                    let _ = fix_monitor_affinity(hwnd);
                }
            }
        }
    }
    apply_stealth_cursor_visibility(app);
}

fn local_cursor_active() -> bool {
    HIDE_CURSOR_FOR_SHARE.load(Ordering::SeqCst) && capture_exclusion_enabled()
}

/// Hide OS cursor over main/overlay while entire-screen share is detected.
/// Does not change WDA / cloak — only cursor visibility inside our windows.
pub fn set_hide_cursor_during_share(app: &AppHandle, hide: bool) {
    let prev = HIDE_CURSOR_FOR_SHARE.swap(hide, Ordering::SeqCst);
    apply_stealth_cursor_visibility(app);
    if prev != hide {
        let active = local_cursor_active();
        eprintln!("[stealth] share cursor hide={active} (local-only pointer)");
        let _ = app.emit(
            "stealth-local-cursor",
            serde_json::json!({ "active": active }),
        );
    }
}

fn apply_stealth_cursor_visibility(app: &AppHandle) {
    let hide = local_cursor_active();
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        // Windows: cursor hidden only while pointer is inside this window.
        let _ = window.set_cursor_visible(!hide);
    }
}

pub fn protect_all_windows(app: &AppHandle) {
    protect_all_windows_inner(app, false);
}

fn protect_all_windows_inner(app: &AppHandle, force: bool) {
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        if !capture_exclusion_enabled() {
            let _ = clear_capture_exclusion(&window);
            continue;
        }
        if !force && verify_capture_protection(&window) {
            continue;
        }
        // Never clear-then-reapply in a loop — clearing creates a capture gap Meet can use.
        if let Err(error) = apply_capture_exclusion(&window) {
            log_affinity_failure_once(window.label(), &error);
        }
    }
    if capture_exclusion_enabled() {
        protect_process_top_level_windows();
    }
    apply_stealth_cursor_visibility(app);
}

pub fn start_capture_guard(app: AppHandle) {
    if !capture_exclusion_enabled() {
        eprintln!(
            "[stealth] capture exclusion OFF (CRACK_ALLOW_CAPTURE=1) — windows visible in share/screenshots"
        );
        protect_all_windows(&app);
        return;
    }
    eprintln!(
        "[stealth] capture exclusion ON — local UI visible, excluded from screen share"
    );
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(std::time::Duration::from_millis(800));
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                protect_all_windows(&handle);
            });
        }
    });
}

/// Active entire-screen share indicators (Meet/Chrome/Edge/Teams/Zoom UI text).
/// Keep these specific to full-screen share — do NOT match "sharing a tab/window"
/// or generic "Stop sharing", or tab/window shares would hide the local UI.
#[cfg(windows)]
const ACTIVE_SHARE_MARKERS: &[&str] = &[
    "sharing your screen",
    "is sharing your screen",
    "you are sharing your screen",
    "you're sharing your screen",
    "presenting your screen",
    "your screen is being shared",
    "you are sharing screen",
];

/// Browser/meeting hosts whose child HWND titles may carry share status.
#[cfg(windows)]
const SHARE_HOST_EXES: &[&str] = &[
    "chrome.exe",
    "msedge.exe",
    "brave.exe",
    "chromium.exe",
    "firefox.exe",
    "opera.exe",
    "teams.exe",
    "ms-teams.exe",
    "zoom.exe",
];

#[cfg(windows)]
fn title_matches_active_share(title: &str) -> bool {
    let lower = title.to_lowercase();
    // Prefer entire-screen phrasing; avoid matching "sharing a tab/window" alone
    // unless it is clearly a full-screen share indicator.
    ACTIVE_SHARE_MARKERS.iter().any(|m| lower.contains(m))
}

#[cfg(windows)]
fn is_share_host_process(path_lower: &str) -> bool {
    SHARE_HOST_EXES.iter().any(|exe| path_lower.ends_with(exe))
}

#[cfg(windows)]
pub fn is_active_screen_share() -> bool {
    use windows::Win32::Foundation::{LPARAM, MAX_PATH};
    use windows::Win32::System::Threading::{
        GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible,
    };

    struct Scan {
        found: bool,
        our_pid: u32,
    }

    unsafe extern "system" fn scan_child(
        hwnd: windows::Win32::Foundation::HWND,
        lparam: windows::Win32::Foundation::LPARAM,
    ) -> windows_core::BOOL {
        let scan = &mut *(lparam.0 as *mut Scan);
        if scan.found {
            return windows_core::BOOL::from(false);
        }

        unsafe {
            let mut buffer = [0u16; 512];
            let len = GetWindowTextW(hwnd, &mut buffer);
            if len > 0 {
                let title = String::from_utf16_lossy(&buffer[..len as usize]);
                if title_matches_active_share(&title) {
                    scan.found = true;
                    return windows_core::BOOL::from(false);
                }
            }
        }
        windows_core::BOOL::from(true)
    }

    unsafe extern "system" fn scan_top_level(
        hwnd: windows::Win32::Foundation::HWND,
        lparam: windows::Win32::Foundation::LPARAM,
    ) -> windows_core::BOOL {
        let scan = &mut *(lparam.0 as *mut Scan);
        if scan.found {
            return windows_core::BOOL::from(false);
        }

        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return windows_core::BOOL::from(true);
            }

            let mut window_pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut window_pid));
            if window_pid == scan.our_pid {
                return windows_core::BOOL::from(true);
            }

            let mut buffer = [0u16; 512];
            let len = GetWindowTextW(hwnd, &mut buffer);
            if len > 0 {
                let title = String::from_utf16_lossy(&buffer[..len as usize]);
                if title_matches_active_share(&title) {
                    scan.found = true;
                    return windows_core::BOOL::from(false);
                }
            }

            let mut is_share_host = false;
            if let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, window_pid) {
                let mut path_buf = [0u16; MAX_PATH as usize];
                let mut path_len = path_buf.len() as u32;
                if QueryFullProcessImageNameW(
                    process,
                    PROCESS_NAME_WIN32,
                    windows::core::PWSTR(path_buf.as_mut_ptr()),
                    &mut path_len,
                )
                .is_ok()
                {
                    let path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
                    is_share_host = is_share_host_process(&path.to_lowercase());
                }
            }

            if is_share_host {
                let _ = EnumChildWindows(Some(hwnd), Some(scan_child), LPARAM(scan as *mut _ as isize));
                if scan.found {
                    return windows_core::BOOL::from(false);
                }
            }
        }

        windows_core::BOOL::from(true)
    }

    let mut scan = Scan {
        found: false,
        our_pid: unsafe { GetCurrentProcessId() },
    };

    unsafe {
        let _ = EnumWindows(Some(scan_top_level), LPARAM(&mut scan as *mut _ as isize));
    }
    scan.found
}

#[cfg(not(windows))]
pub fn is_active_screen_share() -> bool {
    false
}

pub fn harden_overlay(window: &WebviewWindow) -> Result<(), String> {
    window
        .set_always_on_top(true)
        .map_err(|e| e.to_string())?;
    window
        .set_skip_taskbar(true)
        .map_err(|e| e.to_string())?;
    window.set_decorations(false).map_err(|e| e.to_string())?;
    // Apply capture exclusion before TOOLWINDOW disguise when possible.
    let _ = apply_capture_exclusion(window);
    disguise_window(window)?;
    // Square corners — Win11 default round leaves black host pixels at edges.
    let _ = apply_square_corners(window);
    clear_window_backdrop(window);
    apply_capture_exclusion(window)
}

/// Drop any system backdrop. Acrylic/Mica leaves a faint color tint over the window.
fn clear_window_backdrop(window: &WebviewWindow) {
    if let Err(error) = window.set_effects(None::<tauri::utils::config::WindowEffectsConfig>) {
        eprintln!("[glass] {}: clear backdrop failed: {error}", window.label());
    }
    #[cfg(windows)]
    {
        use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};

        // DWMWA_SYSTEMBACKDROP_TYPE = 38; DWMSBT_DISABLE = 1
        const DWMWA_SYSTEMBACKDROP_TYPE: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(38);
        const DWMSBT_DISABLE: i32 = 1;

        if let Ok(hwnd) = hwnd_of(window) {
            let target = affinity_target(hwnd);
            let mut kind = DWMSBT_DISABLE;
            unsafe {
                let _ = DwmSetWindowAttribute(
                    target,
                    DWMWA_SYSTEMBACKDROP_TYPE,
                    &mut kind as *mut i32 as *mut _,
                    std::mem::size_of::<i32>() as u32,
                );
            }
        }
    }
}

/// Force sharp corners so opaque host color never peeks through a DWM curve.
#[cfg(windows)]
fn apply_square_corners(window: &WebviewWindow) -> Result<(), String> {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};

    // DWMWA_WINDOW_CORNER_PREFERENCE = 33; DWMWCP_DONOTROUND = 1
    const DWMWA_WINDOW_CORNER_PREFERENCE: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(33);
    const DWMWCP_DONOTROUND: i32 = 1;

    let hwnd = affinity_target(hwnd_of(window)?);
    let mut preference = DWMWCP_DONOTROUND;
    unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &mut preference as *mut i32 as *mut _,
            std::mem::size_of::<i32>() as u32,
        )
        .map_err(|e| format!("DWM square corners failed: {e}"))
    }
}

#[cfg(not(windows))]
fn apply_square_corners(_window: &WebviewWindow) -> Result<(), String> {
    Ok(())
}

pub fn hide_window(window: &WebviewWindow) -> Result<(), String> {
    // SW_HIDE after WDA_EXCLUDEFROMCAPTURE makes Chromium/Meet paint a black
    // rectangle of the window shape on re-show. Cloak instead — local hide,
    // capture exclusion stays healthy.
    #[cfg(windows)]
    {
        if capture_exclusion_enabled() {
            match set_window_cloaked(window, true) {
                Ok(()) => {
                    eprintln!("[stealth] Ctrl+B hide via DWM cloak (no SW_HIDE)");
                    return Ok(());
                }
                Err(e) => eprintln!("[stealth] cloak hide failed ({e}), falling back to hide()"),
            }
        }
    }
    window.hide().map_err(|e| e.to_string())
}

pub fn show_window(window: &WebviewWindow) -> Result<(), String> {
    let _ = window.unminimize();
    let _ = window.set_always_on_top(true);
    let _ = window.set_skip_taskbar(true);

    #[cfg(windows)]
    {
        if capture_exclusion_enabled() {
            // Uncloak first (no SW_HIDE cycle). Then ensure EXCLUDE — never MONITOR.
            let _ = set_window_cloaked(window, false);
            let _ = window.show();
            let _ = disguise_window(window);
            let _ = apply_square_corners(window);
            refresh_webview_transparency(window);
            clear_window_backdrop(window);
            if let Ok(hwnd) = hwnd_of(window) {
                // Full clean re-apply: NONE → strip → EXCLUDE (kills black-box state).
                restore_exclude_affinity(hwnd);
                eprintln!(
                    "[stealth] Ctrl+B show — affinity={:?}",
                    read_display_affinity(hwnd)
                );
            }
            let _ = window.set_content_protected(true);
            if let Ok(hwnd) = hwnd_of(window) {
                let _ = restore_exclude_affinity(hwnd);
            }
            return Ok(());
        }
    }

    window.show().map_err(|e| e.to_string())?;
    let _ = disguise_window(window);
    refresh_webview_transparency(window);
    clear_window_backdrop(window);
    let _ = apply_capture_exclusion(window);
    Ok(())
}

/// Ensure WDA_EXCLUDEFROMCAPTURE (never leave MONITOR).
/// When exclusion is already on, do not style-strip — that removed
/// WS_EX_TOOLWINDOW and left the process under Task Manager → Apps.
#[cfg(windows)]
fn restore_exclude_affinity(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_MONITOR, WDA_NONE,
    };

    let target = affinity_target(hwnd);
    if read_display_affinity(target) == Some(WDA_EXCLUDEFROMCAPTURE.0) {
        mark_task_manager_background(target);
        return;
    }

    strip_styles_blocking_wda(target);

    if let Some(aff) = read_display_affinity(target) {
        if aff == WDA_EXCLUDEFROMCAPTURE.0 {
            mark_task_manager_background(target);
            return;
        }
        if aff == WDA_MONITOR.0 {
            eprintln!("[stealth] clearing WDA_MONITOR (black-box) → EXCLUDE");
            unsafe {
                let _ = SetWindowDisplayAffinity(target, WDA_NONE);
            }
        }
    }

    unsafe {
        let _ = SetWindowDisplayAffinity(target, WDA_EXCLUDEFROMCAPTURE);
    }
    let _ = apply_dwm_capture_exclusion(target);

    if read_display_affinity(target) == Some(WDA_MONITOR.0) {
        eprintln!("[stealth] EXCLUDE fell back to MONITOR — clearing affinity entirely");
        unsafe {
            let _ = SetWindowDisplayAffinity(target, WDA_NONE);
        }
    }
    mark_task_manager_background(target);
}

#[cfg(windows)]
fn set_window_cloaked(window: &WebviewWindow, cloak: bool) -> Result<(), String> {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};

    const DWMWA_CLOAK: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(13);

    let hwnd = hwnd_of(window)?;
    let target = affinity_target(hwnd);
    let mut value: i32 = if cloak { 1 } else { 0 };
    unsafe {
        DwmSetWindowAttribute(
            target,
            DWMWA_CLOAK,
            &mut value as *mut _ as *const _,
            std::mem::size_of::<i32>() as u32,
        )
        .map_err(|e| format!("DWMWA_CLOAK failed: {e}"))
    }
}

#[cfg(windows)]
const SHOW_DESKTOP_SUBCLASS_ID: usize = 0x4352_414B;

#[cfg(windows)]
#[link(name = "comctl32")]
extern "system" {
    fn SetWindowSubclass(
        hwnd: windows::Win32::Foundation::HWND,
        pfnsubclass: unsafe extern "system" fn(
            windows::Win32::Foundation::HWND,
            u32,
            windows::Win32::Foundation::WPARAM,
            windows::Win32::Foundation::LPARAM,
            usize,
            usize,
        ) -> windows::Win32::Foundation::LRESULT,
        uidsubclass: usize,
        dwrefdata: usize,
    ) -> windows_core::BOOL;
    fn RemoveWindowSubclass(
        hwnd: windows::Win32::Foundation::HWND,
        pfnsubclass: unsafe extern "system" fn(
            windows::Win32::Foundation::HWND,
            u32,
            windows::Win32::Foundation::WPARAM,
            windows::Win32::Foundation::LPARAM,
            usize,
            usize,
        ) -> windows::Win32::Foundation::LRESULT,
        uidsubclass: usize,
    ) -> windows_core::BOOL;
    fn DefSubclassProc(
        hwnd: windows::Win32::Foundation::HWND,
        msg: u32,
        wparam: windows::Win32::Foundation::WPARAM,
        lparam: windows::Win32::Foundation::LPARAM,
    ) -> windows::Win32::Foundation::LRESULT;
}

/// Win+D sends SC_MINIMIZE. Swallow it so Show Desktop cannot hide the app.
/// Ctrl+B still hides via DWM cloak, which does not go through minimize.
#[cfg(windows)]
unsafe extern "system" fn show_desktop_subclass(
    hwnd: windows::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
    _id: usize,
    _data: usize,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::Foundation::LRESULT;
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
    use windows::Win32::UI::WindowsAndMessaging::{
        ShowWindow, SC_MINIMIZE, SIZE_MINIMIZED, SW_RESTORE, WM_NCDESTROY, WM_SIZE, WM_SYSCOMMAND,
    };

    const DWMWA_CLOAK: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(13);
    const DWMWA_CLOAKED: DWMWINDOWATTRIBUTE = DWMWINDOWATTRIBUTE(14);

    if msg == WM_NCDESTROY {
        let _ = RemoveWindowSubclass(hwnd, show_desktop_subclass, SHOW_DESKTOP_SUBCLASS_ID);
        return DefSubclassProc(hwnd, msg, wparam, lparam);
    }

    if msg == WM_SYSCOMMAND && (wparam.0 as u32 & 0xFFF0) == SC_MINIMIZE {
        return LRESULT(0);
    }

    if msg == WM_SIZE && wparam.0 as u32 == SIZE_MINIMIZED {
        static RESTORING: AtomicBool = AtomicBool::new(false);
        if RESTORING.swap(true, Ordering::SeqCst) {
            return DefSubclassProc(hwnd, msg, wparam, lparam);
        }
        let mut cloaked = 0i32;
        let was_cloaked = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut _,
            std::mem::size_of::<i32>() as u32,
        )
        .is_ok()
            && cloaked != 0;
        let result = DefSubclassProc(hwnd, msg, wparam, lparam);
        let _ = ShowWindow(hwnd, SW_RESTORE);
        if was_cloaked {
            let mut value = 1i32;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_CLOAK,
                &mut value as *mut _ as *const _,
                std::mem::size_of::<i32>() as u32,
            );
        }
        RESTORING.store(false, Ordering::SeqCst);
        return result;
    }

    DefSubclassProc(hwnd, msg, wparam, lparam)
}

#[cfg(windows)]
fn show_desktop_owner() -> windows::Win32::Foundation::HWND {
    use windows::Win32::Foundation::{HINSTANCE, HWND};
    use windows::Win32::Graphics::Gdi::HBRUSH;
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, RegisterClassW, HCURSOR, HICON, WNDCLASSW,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP,
    };
    use windows::core::w;

    let existing = SHOW_DESKTOP_OWNER.load(Ordering::Acquire);
    if existing != 0 {
        return HWND(existing as *mut core::ffi::c_void);
    }

    unsafe extern "system" fn owner_wnd_proc(
        hwnd: windows::Win32::Foundation::HWND,
        msg: u32,
        wparam: windows::Win32::Foundation::WPARAM,
        lparam: windows::Win32::Foundation::LPARAM,
    ) -> windows::Win32::Foundation::LRESULT {
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    let created = unsafe {
        let instance: HINSTANCE = GetModuleHandleW(None).unwrap_or_default().into();
        let class_name = w!("CrackShowDesktopOwner");
        let wc = WNDCLASSW {
            style: Default::default(),
            lpfnWndProc: Some(owner_wnd_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: instance,
            hIcon: HICON::default(),
            hCursor: HCURSOR::default(),
            hbrBackground: HBRUSH::default(),
            lpszMenuName: windows::core::PCWSTR::null(),
            lpszClassName: class_name,
        };
        let _ = RegisterClassW(&wc);
        CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            class_name,
            w!(""),
            WS_POPUP,
            -32000,
            -32000,
            0,
            0,
            None,
            None,
            Some(instance),
            None,
        )
        .unwrap_or_default()
    };

    if created.0.is_null() {
        return created;
    }

    match SHOW_DESKTOP_OWNER.compare_exchange(
        0,
        created.0 as isize,
        Ordering::AcqRel,
        Ordering::Acquire,
    ) {
        Ok(_) => created,
        Err(winner) => {
            unsafe {
                let _ = DestroyWindow(created);
            }
            HWND(winner as *mut core::ffi::c_void)
        }
    }
}

/// Show Desktop minimizes unowned top-level windows, then the next Win+D
/// restores them. Main and overlay share a hidden owner so the shell skips
/// them. Only Ctrl+B changes app visibility.
#[cfg(windows)]
fn resist_show_desktop(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindow, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWLP_HWNDPARENT, GW_OWNER,
        SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    };

    let root = affinity_target(hwnd);
    if root.0.is_null() {
        return;
    }

    unsafe {
        let installed = SetWindowSubclass(root, show_desktop_subclass, SHOW_DESKTOP_SUBCLASS_ID, 0);
        if !installed.as_bool() {
            static LOGGED: AtomicBool = AtomicBool::new(false);
            if !LOGGED.swap(true, Ordering::SeqCst) {
                eprintln!("[stealth] show-desktop subclass not installed");
            }
        }
    }

    let owner = show_desktop_owner();
    if owner.0.is_null() || owner == root {
        return;
    }

    let already = unsafe {
        let parent = GetWindowLongPtrW(root, GWLP_HWNDPARENT);
        parent == owner.0 as isize && GetWindow(root, GW_OWNER).ok() == Some(owner)
    };
    if already {
        return;
    }

    unsafe {
        SetWindowLongPtrW(root, GWLP_HWNDPARENT, owner.0 as isize);
        let _ = SetWindowPos(
            root,
            Some(HWND::default()),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
    }

    mark_task_manager_background(root);
    if capture_exclusion_enabled() {
        let _ = reassert_affinity_only(root);
    }

    static LOGGED: AtomicBool = AtomicBool::new(false);
    if !LOGGED.swap(true, Ordering::SeqCst) {
        eprintln!("[stealth] Win+D leaves the app up — show/hide stays Ctrl+B");
    }
}

#[cfg(windows)]
fn set_show_desktop_owner_topmost(enabled: bool) {
    let raw = SHOW_DESKTOP_OWNER.load(Ordering::Acquire);
    if raw == 0 {
        return;
    }
    let hwnd = windows::Win32::Foundation::HWND(raw as *mut core::ffi::c_void);
    set_topmost_flag(hwnd, enabled);
}

#[cfg(windows)]
pub fn disguise_window(window: &WebviewWindow) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowTextW, GWL_EXSTYLE, WS_EX_APPWINDOW,
        WS_EX_TOOLWINDOW,
    };

    window.set_title("").map_err(|e| e.to_string())?;

    let hwnd = hwnd_of(window)?;
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let disguised = (style | WS_EX_TOOLWINDOW.0) & !WS_EX_APPWINDOW.0;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, disguised as isize);
        let _ = SetWindowTextW(hwnd, windows_core::w!(""));
    }
    if capture_exclusion_enabled() {
        restore_exclude_affinity(hwnd);
    }
    // restore_exclude may strip TOOLWINDOW so WDA can be applied. Put it back
    // last so Task Manager keeps this process under Background processes.
    mark_task_manager_background(hwnd);
    resist_show_desktop(hwnd);
    Ok(())
}

#[cfg(not(windows))]
pub fn disguise_window(window: &WebviewWindow) -> Result<(), String> {
    window.set_title("").map_err(|e| e.to_string())
}

#[cfg(windows)]
pub fn verify_capture_protection(window: &WebviewWindow) -> bool {
    hwnd_of(window)
        .map(|hwnd| is_capture_excluded(hwnd))
        .unwrap_or(false)
}

#[cfg(not(windows))]
pub fn verify_capture_protection(window: &WebviewWindow) -> bool {
    false
}

pub fn collect_stealth_status(
    app: &AppHandle,
    click_through: bool,
    audio_available: bool,
    audio_capturing: bool,
    manually_hidden: bool,
    share_fallback_hidden: bool,
) -> StealthStatus {
    let mut capture_protected_windows = 0u32;
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        if window.is_visible().unwrap_or(false) && verify_capture_protection(&window) {
            capture_protected_windows += 1;
        }
    }

    let invisible_to_screen_share =
        manually_hidden || share_fallback_hidden || capture_protected_windows > 0;

    #[cfg(windows)]
    let platform = "windows".to_string();
    #[cfg(target_os = "macos")]
    let platform = "macos".to_string();
    #[cfg(not(any(windows, target_os = "macos")))]
    let platform = "other".to_string();

    let invisible_in_dock = true;

    let invisible_to_activity_monitor = app
        .get_webview_window("main")
        .and_then(|window| window.title().ok())
        .map(|title| title.is_empty())
        .unwrap_or(true);

    let invisible_to_tray = true;
    let supports_audio = audio_available;
    let undetectable_by_browser = true;

    let all_active = supports_audio
        && invisible_in_dock
        && invisible_to_screen_share
        && invisible_to_tray
        && invisible_to_activity_monitor
        && click_through
        && undetectable_by_browser;

    StealthStatus {
        supports_audio,
        invisible_in_dock,
        invisible_to_screen_share,
        invisible_to_tray,
        invisible_to_activity_monitor,
        click_through,
        undetectable_by_browser,
        all_active,
        platform,
        capture_protected_windows,
        audio_capturing,
        local_cursor_active: local_cursor_active(),
    }
}

/// Toolbar (`main`) and output (`overlay`) are both always-on-top. A native
/// file dialog owned by the toolbar opens under the output window, so the
/// picker is trapped between them. Drop both, then keep the dialog above.
pub fn prepare_file_dialog(app: &AppHandle) {
    set_app_windows_always_on_top(app, false);
    #[cfg(windows)]
    {
        // Snapshot before the picker exists so we only raise the new dialog.
        let baseline = visible_toplevel_hwnds();
        let generation = FILE_DIALOG_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
        let app = app.clone();
        std::thread::spawn(move || watch_file_dialog(app, generation, baseline));
    }
}

pub fn finish_file_dialog(app: &AppHandle) {
    #[cfg(windows)]
    {
        // Stop the watcher from stacking the output window above settings.
        FILE_DIALOG_GENERATION.fetch_add(1, Ordering::SeqCst);
    }
    restore_window_stack_after_file_dialog(app);
}

#[derive(Serialize)]
pub struct PickedResumeFile {
    pub name: String,
    pub mime: String,
    pub base64: String,
}

const RESUME_PICK_MAX_BYTES: u64 = 8 * 1024 * 1024;

/// Open a real Windows file dialog and return the chosen resume.
/// The WebView file input was dropping PDF selections: its focus handler
/// closed the picker before the change event, so the upload never started.
pub fn pick_resume_file(app: &AppHandle) -> Result<Option<PickedResumeFile>, String> {
    #[cfg(windows)]
    {
        prepare_file_dialog(app);
        let (tx, rx) = std::sync::mpsc::channel();
        let app_ui = app.clone();
        let queued = app.run_on_main_thread(move || {
            let _ = tx.send(show_resume_dialog(&app_ui));
        });
        if let Err(err) = queued {
            finish_file_dialog(app);
            return Err(format!("Could not open the file picker ({err})"));
        }
        let result = rx
            .recv()
            .unwrap_or_else(|_| Err("Could not open the file picker".to_string()));
        finish_file_dialog(app);
        return result;
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("Resume upload is only available on Windows.".into())
    }
}

#[cfg(windows)]
fn show_resume_dialog(app: &AppHandle) -> Result<Option<PickedResumeFile>, String> {
    use base64::Engine;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::Common::COMDLG_FILTERSPEC;
    use windows::Win32::UI::Shell::{
        FileOpenDialog, IFileOpenDialog, FOS_FILEMUSTEXIST, FOS_FORCEFILESYSTEM, FOS_NOCHANGEDIR,
        FOS_PATHMUSTEXIST, FILEOPENDIALOGOPTIONS, SIGDN_FILESYSPATH,
    };
    use windows::core::PCWSTR;

    unsafe {
        // The UI thread is already STA because of WebView2. S_FALSE means that.
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);

        let dialog: IFileOpenDialog =
            CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)
                .map_err(|err| format!("Could not open the file picker ({err})"))?;

        let current = dialog
            .GetOptions()
            .map_err(|err| format!("Could not open the file picker ({err})"))?;
        dialog
            .SetOptions(FILEOPENDIALOGOPTIONS(
                current.0
                    | FOS_FORCEFILESYSTEM.0
                    | FOS_FILEMUSTEXIST.0
                    | FOS_PATHMUSTEXIST.0
                    | FOS_NOCHANGEDIR.0,
            ))
            .map_err(|err| format!("Could not open the file picker ({err})"))?;

        let resume_name = wide("Resume / CV");
        let resume_spec =
            wide("*.pdf;*.doc;*.docx;*.txt;*.md;*.markdown;*.rtf;*.odt;*.png;*.jpg;*.jpeg");
        let pdf_name = wide("PDF");
        let pdf_spec = wide("*.pdf");
        let all_name = wide("All files");
        let all_spec = wide("*.*");
        let filters = [
            COMDLG_FILTERSPEC {
                pszName: PCWSTR(resume_name.as_ptr()),
                pszSpec: PCWSTR(resume_spec.as_ptr()),
            },
            COMDLG_FILTERSPEC {
                pszName: PCWSTR(pdf_name.as_ptr()),
                pszSpec: PCWSTR(pdf_spec.as_ptr()),
            },
            COMDLG_FILTERSPEC {
                pszName: PCWSTR(all_name.as_ptr()),
                pszSpec: PCWSTR(all_spec.as_ptr()),
            },
        ];
        dialog
            .SetFileTypes(&filters)
            .map_err(|err| format!("Could not open the file picker ({err})"))?;
        let _ = dialog.SetFileTypeIndex(1);
        let title = wide("Upload Resume / CV");
        let _ = dialog.SetTitle(PCWSTR(title.as_ptr()));

        let owner = main_dialog_owner(app);
        eprintln!("[resume] file dialog open");
        if let Err(err) = dialog.Show(owner) {
            if dialog_cancelled(&err) {
                eprintln!("[resume] file dialog cancelled");
                return Ok(None);
            }
            return Err(format!("Could not open the file picker ({err})"));
        }

        let item = dialog
            .GetResult()
            .map_err(|_| "Could not read the selected file.".to_string())?;
        let display = item
            .GetDisplayName(SIGDN_FILESYSPATH)
            .map_err(|_| "Could not read the selected file.".to_string())?;
        let path = display
            .to_string()
            .map_err(|_| "Could not read the selected file.".to_string())?;
        CoTaskMemFree(Some(display.0 as *const core::ffi::c_void));

        let name = std::path::Path::new(&path)
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "resume.pdf".to_string());
        let ext = std::path::Path::new(&name)
            .extension()
            .map(|s| s.to_string_lossy().to_ascii_lowercase())
            .unwrap_or_default();
        if !matches!(
            ext.as_str(),
            "pdf" | "doc" | "docx" | "txt" | "md" | "markdown" | "rtf" | "odt" | "png" | "jpg" | "jpeg"
        ) {
            return Err(
                "Unsupported file type. Choose a PDF, DOC, DOCX, TXT, MD, RTF, ODT, or PNG/JPG."
                    .into(),
            );
        }

        let meta = std::fs::metadata(&path).map_err(|_| "Could not read the selected file.".to_string())?;
        if !meta.is_file() {
            return Err("Choose a file, not a folder.".into());
        }
        if meta.len() == 0 {
            return Err("This file is empty.".into());
        }
        if meta.len() > RESUME_PICK_MAX_BYTES {
            return Err("This file is too large (max 8 MB).".into());
        }
        let bytes = std::fs::read(&path).map_err(|_| "Could not read the selected file.".to_string())?;
        eprintln!("[resume] picked {name} ({} bytes)", bytes.len());
        Ok(Some(PickedResumeFile {
            mime: mime_for_resume_ext(&ext).to_string(),
            name,
            base64: base64::engine::general_purpose::STANDARD.encode(bytes),
        }))
    }
}

#[cfg(windows)]
fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn dialog_cancelled(err: &windows::core::Error) -> bool {
    // HRESULT_FROM_WIN32(ERROR_CANCELLED)
    err.code().0 == 0x8007_04C7u32 as i32
}

#[cfg(windows)]
fn main_dialog_owner(
    app: &AppHandle,
) -> Option<windows::Win32::Foundation::HWND> {
    let window = app.get_webview_window("main")?;
    let hwnd = hwnd_of(&window).ok()?;
    let root = affinity_target(hwnd);
    if root.is_invalid() {
        None
    } else {
        Some(root)
    }
}

fn mime_for_resume_ext(ext: &str) -> &'static str {
    match ext {
        "pdf" => "application/pdf",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "txt" | "md" | "markdown" => "text/plain",
        "rtf" => "application/rtf",
        "odt" => "application/vnd.oasis.opendocument.text",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        _ => "application/octet-stream",
    }
}

fn set_one_window_topmost(app: &AppHandle, label: &str, enabled: bool) {
    let Some(window) = app.get_webview_window(label) else {
        return;
    };
    let _ = window.set_always_on_top(enabled);
    #[cfg(windows)]
    if let Ok(hwnd) = hwnd_of(&window) {
        set_topmost_flag(affinity_target(hwnd), enabled);
    }
}

pub fn set_app_windows_always_on_top(app: &AppHandle, enabled: bool) {
    // Owned windows stay above their owner. Drop the hidden owner out of the
    // topmost band first so a file dialog can cover the toolbar and output.
    #[cfg(windows)]
    if !enabled {
        set_show_desktop_owner_topmost(false);
    }
    for label in ["main", "overlay"] {
        set_one_window_topmost(app, label, enabled);
    }
    #[cfg(windows)]
    if enabled {
        set_show_desktop_owner_topmost(true);
    }
}

/// Settings are drawn in the toolbar window, which extends over the output.
/// Raise output first, then the toolbar, so the settings popup stays on top.
fn restore_window_stack_after_file_dialog(app: &AppHandle) {
    #[cfg(windows)]
    set_show_desktop_owner_topmost(true);
    set_one_window_topmost(app, "overlay", true);
    set_one_window_topmost(app, "main", true);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.set_focus();
    }
}

#[cfg(windows)]
fn set_topmost_flag(hwnd: windows::Win32::Foundation::HWND, enabled: bool) {
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };

    let after = if enabled { HWND_TOPMOST } else { HWND_NOTOPMOST };
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(after),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
    }
}

#[cfg(windows)]
fn watch_file_dialog(app: AppHandle, generation: u64, baseline: HashSet<isize>) {
    let started = std::time::Instant::now();
    let mut seen = false;
    let mut announced = false;

    loop {
        if FILE_DIALOG_GENERATION.load(Ordering::SeqCst) != generation {
            return;
        }
        if started.elapsed() > std::time::Duration::from_secs(180) {
            break;
        }

        match find_file_dialog(&app, &baseline) {
            Some(hwnd) => {
                seen = true;
                let roots = app_toplevel_hwnds(&app);
                if !announced || app_window_covers(hwnd, &roots) {
                    raise_file_dialog(hwnd);
                    if !announced {
                        eprintln!("[stealth] file dialog raised above app windows");
                        announced = true;
                    }
                }
            }
            None if seen => break,
            None if started.elapsed() > std::time::Duration::from_secs(8) => return,
            None => {}
        }

        std::thread::sleep(std::time::Duration::from_millis(40));
    }

    if FILE_DIALOG_GENERATION.load(Ordering::SeqCst) == generation {
        restore_window_stack_after_file_dialog(&app);
    }
}

#[cfg(windows)]
fn app_toplevel_hwnds(app: &AppHandle) -> Vec<windows::Win32::Foundation::HWND> {
    let mut roots = Vec::new();
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        let Ok(hwnd) = hwnd_of(&window) else {
            continue;
        };
        let root = affinity_target(hwnd);
        if !roots.contains(&root) {
            roots.push(root);
        }
    }
    roots
}

#[cfg(windows)]
fn app_process_tree(our_pid: u32) -> HashSet<u32> {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let mut tree = HashSet::new();
    tree.insert(our_pid);

    let Ok(snapshot) = (unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) }) else {
        return tree;
    };

    let mut parents = Vec::new();
    unsafe {
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..PROCESSENTRY32W::default()
        };
        if Process32FirstW(snapshot, &mut entry).is_ok() {
            loop {
                parents.push((entry.th32ProcessID, entry.th32ParentProcessID));
                if Process32NextW(snapshot, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snapshot);
    }

    let mut grew = true;
    while grew {
        grew = false;
        for (pid, parent) in &parents {
            if tree.contains(parent) && tree.insert(*pid) {
                grew = true;
            }
        }
    }
    tree
}

#[cfg(windows)]
fn visible_toplevel_hwnds() -> HashSet<isize> {
    use windows::Win32::Foundation::{LPARAM, HWND};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, IsWindowVisible};

    struct Scan {
        hwnds: Vec<isize>,
    }

    unsafe extern "system" fn on_window(hwnd: HWND, lparam: LPARAM) -> windows_core::BOOL {
        let scan = &mut *(lparam.0 as *mut Scan);
        unsafe {
            if IsWindowVisible(hwnd).as_bool() {
                scan.hwnds.push(hwnd.0 as isize);
            }
        }
        windows_core::BOOL::from(true)
    }

    let mut scan = Scan { hwnds: Vec::new() };
    unsafe {
        let _ = EnumWindows(Some(on_window), LPARAM(&mut scan as *mut Scan as isize));
    }
    scan.hwnds.into_iter().collect()
}

#[cfg(windows)]
fn find_file_dialog(
    app: &AppHandle,
    baseline: &HashSet<isize>,
) -> Option<windows::Win32::Foundation::HWND> {
    use windows::Win32::Foundation::{LPARAM, HWND};
    use windows::Win32::System::Threading::GetCurrentProcessId;
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetAncestor, GetClassNameW, GetWindow, GetWindowTextW,
        GetWindowThreadProcessId, IsWindowVisible, GA_ROOT, GW_OWNER,
    };

    struct Scan {
        ours: Vec<HWND>,
        tree: HashSet<u32>,
        baseline: Vec<isize>,
        best: HWND,
        best_score: u8,
    }

    let ours = app_toplevel_hwnds(app);
    if ours.is_empty() {
        return None;
    }

    unsafe extern "system" fn on_window(hwnd: HWND, lparam: LPARAM) -> windows_core::BOOL {
        let scan = &mut *(lparam.0 as *mut Scan);
        unsafe {
            if !IsWindowVisible(hwnd).as_bool()
                || scan.ours.iter().any(|own| *own == hwnd)
                || scan.baseline.iter().any(|key| *key == hwnd.0 as isize)
            {
                return windows_core::BOOL::from(true);
            }

            let mut class_buf = [0u16; 64];
            let class_len = GetClassNameW(hwnd, &mut class_buf);
            if class_len <= 0 {
                return windows_core::BOOL::from(true);
            }
            let class = String::from_utf16_lossy(&class_buf[..class_len as usize]);
            if matches!(
                class.as_str(),
                "Chrome_WidgetWin_0"
                    | "Chrome_WidgetWin_1"
                    | "Intermediate D3D Window"
                    | "IME"
                    | "MSCTFIME UI"
                    | "tooltips_class32"
            ) {
                return windows_core::BOOL::from(true);
            }

            let mut title_buf = [0u16; 8];
            if GetWindowTextW(hwnd, &mut title_buf) <= 0 {
                return windows_core::BOOL::from(true);
            }

            let mut pid = 0u32;
            let _ = GetWindowThreadProcessId(hwnd, Some(&mut pid));
            let owner = GetWindow(hwnd, GW_OWNER).unwrap_or_default();
            let owner_root = if owner.is_invalid() {
                HWND::default()
            } else {
                GetAncestor(owner, GA_ROOT)
            };
            let owned = scan
                .ours
                .iter()
                .any(|own| *own == owner || *own == owner_root);
            let in_tree = scan.tree.contains(&pid);
            // #32770 is the classic file dialog. Win11 may host the picker in
            // another class that is still owned by our window.
            let score = if owned && class == "#32770" {
                4
            } else if owned {
                3
            } else if in_tree && class == "#32770" {
                2
            } else {
                0
            };
            if score > scan.best_score {
                scan.best = hwnd;
                scan.best_score = score;
            }
        }
        windows_core::BOOL::from(true)
    }

    let mut scan = Scan {
        ours,
        tree: app_process_tree(unsafe { GetCurrentProcessId() }),
        baseline: baseline.iter().copied().collect(),
        best: HWND::default(),
        best_score: 0,
    };
    unsafe {
        let _ = EnumWindows(Some(on_window), LPARAM(&mut scan as *mut Scan as isize));
    }
    if scan.best_score == 0 || scan.best.is_invalid() {
        None
    } else {
        Some(scan.best)
    }
}

#[cfg(windows)]
fn app_window_covers(dialog: windows::Win32::Foundation::HWND, roots: &[windows::Win32::Foundation::HWND]) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{
        GetTopWindow, GetWindow, IsWindowVisible, GW_HWNDNEXT,
    };

    let mut cursor = unsafe { GetTopWindow(None) }.ok();
    let mut guard = 0u8;
    while let Some(hwnd) = cursor {
        if hwnd.is_invalid() {
            break;
        }
        if hwnd == dialog {
            return false;
        }
        if roots.contains(&hwnd) && unsafe { IsWindowVisible(hwnd) }.as_bool() {
            return true;
        }
        cursor = unsafe { GetWindow(hwnd, GW_HWNDNEXT) }
            .ok()
            .filter(|next| !next.is_invalid());
        guard += 1;
        if guard > 80 {
            break;
        }
    }
    false
}

#[cfg(windows)]
fn raise_file_dialog(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetWindowThreadProcessId, SetForegroundWindow, SetWindowPos,
        HWND_TOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
    };

    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
        );

        let foreground = GetForegroundWindow();
        let foreground_thread = GetWindowThreadProcessId(foreground, None);
        let target_thread = GetWindowThreadProcessId(hwnd, None);
        let current = GetCurrentThreadId();
        let attach_foreground = foreground_thread != 0
            && foreground_thread != current
            && AttachThreadInput(current, foreground_thread, true).as_bool();
        let attach_target = target_thread != 0
            && target_thread != current
            && target_thread != foreground_thread
            && AttachThreadInput(current, target_thread, true).as_bool();
        let _ = SetForegroundWindow(hwnd);
        if attach_target {
            let _ = AttachThreadInput(current, target_thread, false);
        }
        if attach_foreground {
            let _ = AttachThreadInput(current, foreground_thread, false);
        }
    }
}

pub fn apply_auto_stealth(app: &AppHandle) {
    for label in ["main", "overlay"] {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        if let Err(error) = disguise_window(&window) {
            eprintln!("[stealth] auto disguise failed for '{label}': {error}");
        }
    }

    protect_all_windows(app);

    if let Some(overlay) = app.get_webview_window("overlay") {
        if let Err(error) = overlay.set_ignore_cursor_events(false) {
            eprintln!("[stealth] overlay click-through disabled: {error}");
        }
    }
}
