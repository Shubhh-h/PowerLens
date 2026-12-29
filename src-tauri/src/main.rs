#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

#[cfg(all(target_os = "linux", feature = "capture"))]
mod capture;
mod recorder;
mod sampler;
mod store;
use powerlens::{Monitor, Profile};
use std::sync::Mutex;
use tauri::Manager;
#[cfg(target_os = "linux")]
use webkit2gtk::{CacheModel, HardwareAccelerationPolicy, SettingsExt, WebContextExt, WebViewExt};

// The single local utility window has no WebGL or video surfaces.
#[cfg(target_os = "linux")]
fn configure_view(app: &tauri::App) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("main") {
        window.with_webview(|view| {
            let webview = view.inner();
            if let Some(context) = webview.context() {
                context.set_cache_model(CacheModel::DocumentViewer);
            }
            if let Some(settings) = webview.settings() {
                settings.set_enable_media(false);
                settings.set_enable_webgl(false);
                settings.set_enable_webaudio(false);
                settings.set_enable_page_cache(false);
                settings.set_hardware_acceleration_policy(HardwareAccelerationPolicy::Never);
            }
        })?;
    }
    Ok(())
}

// The renderer touches many sparse regions. On THP-always hosts these small
// allocations can each back 2 MiB. Use ordinary pages in this process and
// its WebKit children only. A kernel or sandbox declining the hint is fine.
#[cfg(target_os = "linux")]
fn prefer_small_pages() {
    if std::env::var_os("POWERLENS_KEEP_THP").is_none() {
        // SAFETY: PR_SET_THP_DISABLE takes four integer arguments, no pointers.
        unsafe {
            libc::prctl(
                libc::PR_SET_THP_DISABLE,
                1 as libc::c_long,
                0 as libc::c_ulong,
                0 as libc::c_ulong,
                0 as libc::c_ulong,
            );
        }
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    prefer_small_pages();
    let arg = std::env::args().nth(1);
    if arg.as_deref() == Some("--record") {
        if let Err(e) = recorder::run() {
            eprintln!("PowerLens recorder failed: {e}");
            std::process::exit(1);
        }
        return;
    }
    if let Some(mode @ ("--benchmark" | "--benchmark-full")) = arg.as_deref() {
        let profile = if mode == "--benchmark-full" {
            Profile::Detail
        } else {
            Profile::Overview
        };
        let mut monitor = Monitor::default();
        let start = std::time::Instant::now();
        for _ in 0..30 {
            std::hint::black_box(monitor.sample_for(profile));
        }
        println!("30 scans in {:?}", start.elapsed());
        return;
    }
    // WebKit selects a renderer before the WebView settings callback.
    // Set defaults for this process only, before launching any worker or GTK.
    #[cfg(target_os = "linux")]
    if std::env::var_os("__EGL_VENDOR_LIBRARY_DIRS").is_none()
        && std::env::var_os("__EGL_VENDOR_LIBRARY_FILENAMES").is_none()
        && std::env::var_os("POWERLENS_KEEP_EGL").is_none()
    {
        // With software rendering the libglvnd EGL vendors are unused. On Wayland
        // loading their shared objects alone costs tens of MiB, even without
        // creating a context. Restrict discovery only in this application.
        std::env::set_var("__EGL_VENDOR_LIBRARY_FILENAMES", "");
    }
    #[cfg(target_os = "linux")]
    for (name, value) in [
        // WebKitGTK animates overlay scrollbars after pointer movement. On
        // Wayland a fade can invalidate the entire CPU-painted surface for
        // seconds. Keep an ordinary, draggable scrollbar in this process.
        ("GTK_OVERLAY_SCROLLING", "0"),
        ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
        ("WEBKIT_DISABLE_COMPOSITING_MODE", "1"),
        // WebKitGTK can probe every primary DRM node to find a display
        // refresh source, even in software mode. Use its timer fallback.
        ("WEBKIT_FORCE_VBLANK_TIMER", "1"),
        // The UI updates in response to input and infrequent snapshots. Avoid
        // retaining optimizing compilers and generated code between samples.
        ("JSC_useJIT", "false"),
    ] {
        if std::env::var_os(name).is_none() {
            std::env::set_var(name, value)
        }
    }
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(target_os = "linux")]
            configure_view(app)?;
            #[cfg(all(target_os = "linux", feature = "capture"))]
            capture::capture(app.handle().clone());
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            app.manage(recorder::desktop_guard(&dir)?);
            let path = dir.join("history.db");
            let db = rusqlite::Connection::open(&path)?;
            store::init(&db)?;
            app.manage(store::Store(Mutex::new(rusqlite::Connection::open(path)?)));
            app.manage(sampler::start(db)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sampler::watch,
            store::history,
            store::recent,
            export_report
        ])
        .run(tauri::generate_context!())
        .expect("Desktop startup failed")
}
#[tauri::command]
fn export_report(app: tauri::AppHandle, content: String, format: String) -> Result<String, String> {
    use std::io::Write;
    if !matches!(format.as_str(), "md" | "csv" | "json") || content.len() > 32768 {
        return Err("Invalid report".into());
    }
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let p = dir.join(format!(
        "experiment-{}.{}",
        powerlens::sensor::now(),
        format
    ));
    std::fs::File::create_new(&p)
        .and_then(|mut f| f.write_all(content.as_bytes()))
        .map_err(|e| e.to_string())?;
    Ok(p.display().to_string())
}
