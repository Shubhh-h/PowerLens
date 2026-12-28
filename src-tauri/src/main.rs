#[cfg(feature = "capture")]
mod capture;
mod recorder;
mod sampler;
mod store;
use powerlens::{Monitor, Profile};
use std::sync::Mutex;
use tauri::Manager;
use webkit2gtk::{CacheModel, HardwareAccelerationPolicy, SettingsExt, WebContextExt, WebViewExt};

// The single local utility window has no WebGL or video surfaces.
fn configure_view(app: &tauri::App) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("main") {
        window.with_webview(|view| {
            let webview = view.inner();
            if let Some(context) = webview.context() {
                context.set_cache_model(CacheModel::DocumentViewer);
            }
            if let Some(settings) = webview.settings() {
                settings.set_enable_webgl(false);
                settings.set_enable_webaudio(false);
                settings.set_enable_page_cache(false);
                settings.set_hardware_acceleration_policy(HardwareAccelerationPolicy::Never);
            }
        })?;
    }
    Ok(())
}

fn main() {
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
    for name in [
        "WEBKIT_DISABLE_DMABUF_RENDERER",
        "WEBKIT_DISABLE_COMPOSITING_MODE",
    ] {
        if std::env::var_os(name).is_none() {
            std::env::set_var(name, "1")
        }
    }
    tauri::Builder::default()
        .setup(|app| {
            configure_view(app)?;
            #[cfg(feature = "capture")]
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
