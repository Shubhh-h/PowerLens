// Opt-in maintainer smoke test. Only the application's own WebView is captured.
use tauri::Manager;
use webkit2gtk::{SnapshotOptions, SnapshotRegion, WebViewExt};
pub fn capture(handle: tauri::AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(14));
        let window = handle.get_webview_window("main").unwrap();
        window
            .with_webview(move |view| {
                view.inner().snapshot(
                    SnapshotRegion::Visible,
                    SnapshotOptions::empty(),
                    None::<&webkit2gtk::gio::Cancellable>,
                    move |surface| {
                        let surface: cairo::Surface = surface.unwrap();
                        surface
                            .write_to_png(&mut std::fs::File::create_new("overview.png").unwrap())
                            .unwrap();
                        handle.exit(0)
                    },
                );
            })
            .unwrap();
    });
}
