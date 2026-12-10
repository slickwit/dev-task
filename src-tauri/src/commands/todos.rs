use crate::services::window_service::open_todo_window;

#[tauri::command]
pub async fn todo_create_window(app: tauri::AppHandle) -> Result<(), String> {
    open_todo_window(&app)
}
