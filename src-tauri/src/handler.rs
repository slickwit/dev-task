use tauri::Manager;

#[tauri::command]
pub async fn todo_create_window(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview_window("todo") {
        let _ = webview.unminimize();
        let _ = webview.show();
        webview.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let webview = if let Some(window_config) = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "todo")
        .cloned()
    {
        tauri::WebviewWindowBuilder::from_config(&app, &window_config)
            .map_err(|e| e.to_string())?
            .build()
            .map_err(|e| e.to_string())?
    } else {
        tauri::WebviewWindowBuilder::new(
            &app,
            "todo",
            tauri::WebviewUrl::App("todo/index.html".into()),
        )
        .title("Todo - DevTask~")
        .inner_size(300.0, 240.0)
        .always_on_top(true)
        .build()
        .map_err(|e| e.to_string())?
    };

    webview.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}
