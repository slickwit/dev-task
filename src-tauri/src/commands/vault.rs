use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::{
    models::app_state::VaultSessionState,
    services::{
        vault_service::{
            self, DroppedVaultFile, NativeBackupImportResult, VaultAuthMode, VaultExportBundle,
            VaultFileEntry, VaultFilePreview, VaultFolder, VaultSnapshot, VaultStatus,
        },
        window_service::open_vault_window,
    },
};

#[tauri::command]
pub async fn vault_create_window(app: AppHandle) -> Result<(), String> {
    open_vault_window(&app)
}

fn resolve_vault_root(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(vault_service::vault_root_dir(&data_dir))
}

#[tauri::command]
pub async fn vault_get_status(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
) -> Result<VaultStatus, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::get_status(&root, &state)
}

#[tauri::command]
pub async fn vault_unlock(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    password: Option<String>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::unlock_vault(&root, &state, password)
}

#[tauri::command]
pub async fn vault_lock(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
) -> Result<VaultStatus, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::lock_vault(&root, &state)
}

#[tauri::command]
pub async fn vault_verify_auth(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    password: Option<String>,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::verify_vault_auth(&root, &state, password)
}

#[tauri::command]
pub async fn vault_get_snapshot(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::get_snapshot(&root, &state)
}

#[tauri::command]
pub async fn vault_change_auth_mode(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    new_mode: VaultAuthMode,
    new_password: Option<String>,
) -> Result<VaultStatus, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::change_auth_mode(&root, &state, new_mode, new_password)
}

#[tauri::command]
pub async fn vault_create_folder(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    name: String,
    parent_id: Option<String>,
) -> Result<VaultFolder, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::create_folder(&root, &state, name, parent_id)
}

#[tauri::command]
pub async fn vault_rename_folder(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    id: String,
    name: String,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::rename_folder(&root, &state, id, name)
}

#[tauri::command]
pub async fn vault_delete_folder(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    id: String,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::delete_folder(&root, &state, id)
}

#[tauri::command]
pub async fn vault_import_files(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    paths: Vec<String>,
    folder_id: Option<String>,
) -> Result<Vec<VaultFileEntry>, String> {
    let root = resolve_vault_root(&app)?;
    let state_ref = state.inner();
    let key = state_ref
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::import_files(&root, &temp_state, paths, folder_id)
    })
    .await
    .map_err(|e| format!("Vault import task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_import_directory(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    dir_path: String,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    let key = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::import_directory(&root, &temp_state, dir_path, parent_folder_id)
    })
    .await
    .map_err(|e| format!("Vault directory import task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_import_paths(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    paths: Vec<String>,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    let key = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::import_paths(&root, &temp_state, paths, parent_folder_id)
    })
    .await
    .map_err(|e| format!("Vault path import task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_import_dropped_entries(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    entries: Vec<DroppedVaultFile>,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    let key = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::import_dropped_entries(&root, &temp_state, entries, parent_folder_id)
    })
    .await
    .map_err(|e| format!("Vault drop import task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_begin_drop_upload(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
) -> Result<String, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::begin_drop_upload(&root, &state)
}

#[tauri::command]
pub async fn vault_append_drop_chunk(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    upload_id: String,
    chunk_base64: String,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    let key = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::append_drop_chunk(&root, &temp_state, &upload_id, &chunk_base64)
    })
    .await
    .map_err(|e| format!("Vault chunk write task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_finish_drop_upload(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    upload_id: String,
    relative_folder: Vec<String>,
    name: String,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let root = resolve_vault_root(&app)?;
    let key = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone();
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState {
            unlocked_key: std::sync::Mutex::new(key),
            session_dir: std::sync::Mutex::new(None),
        };
        vault_service::finish_drop_upload(
            &root,
            &temp_state,
            &upload_id,
            relative_folder,
            name,
            parent_folder_id,
        )
    })
    .await
    .map_err(|e| format!("Vault finalize upload task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_abort_drop_upload(app: AppHandle, upload_id: String) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::abort_drop_upload(&root, &upload_id);
    Ok(())
}

#[tauri::command]
pub async fn vault_read_file_preview(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    id: String,
) -> Result<VaultFilePreview, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::read_file_text_preview(&root, &state, id)
}

#[tauri::command]
pub async fn vault_export_decrypted_file(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    id: String,
    dest_path: String,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::export_decrypted_file(&root, &state, id, dest_path)
}

#[tauri::command]
pub async fn vault_delete_file(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    id: String,
) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    vault_service::delete_file(&root, &state, id)
}

#[tauri::command]
pub async fn vault_open_file_location(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    file_id: Option<String>,
    folder_id: Option<String>,
) -> Result<String, String> {
    let root = resolve_vault_root(&app)?;
    let target = vault_service::prepare_unlocked_file_location(&root, &state, file_id, folder_id)?;
    app.opener()
        .reveal_item_in_dir(&target)
        .map_err(|e| format!("Failed to open file location: {e}"))?;
    Ok(target)
}

#[tauri::command]
pub async fn vault_reveal_encrypted_storage(app: AppHandle) -> Result<(), String> {
    let root = resolve_vault_root(&app)?;
    std::fs::create_dir_all(&root)
        .map_err(|e| format!("Failed to access vault directory: {e}"))?;
    app.opener()
        .open_path(root.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Failed to open encrypted storage folder: {e}"))
}

#[tauri::command]
pub async fn vault_export_encrypted_bundle(
    app: AppHandle,
) -> Result<Option<VaultExportBundle>, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::export_encrypted_bundle(&root)
}

#[tauri::command]
pub async fn vault_write_workspace_backup(
    app: AppHandle,
    target_path: String,
    workspace_json: String,
    include_key_vault: bool,
) -> Result<usize, String> {
    let root = resolve_vault_root(&app)?;
    let emit_handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        vault_service::write_workspace_backup_streaming(
            &root,
            std::path::Path::new(&target_path),
            &workspace_json,
            include_key_vault,
            move |progress| {
                let _ = emit_handle.emit("vault://export-progress", progress);
            },
        )
    })
    .await
    .map_err(|e| format!("Backup export task failed: {e}"))?
}

#[tauri::command]
pub async fn vault_import_encrypted_bundle(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    bundle: VaultExportBundle,
) -> Result<VaultStatus, String> {
    let root = resolve_vault_root(&app)?;
    vault_service::import_encrypted_bundle(&root, &state, bundle)
}

#[tauri::command]
pub async fn vault_import_workspace_backup(
    app: AppHandle,
    state: State<'_, VaultSessionState>,
    source_path: String,
) -> Result<NativeBackupImportResult, String> {
    let root = resolve_vault_root(&app)?;
    let emit_handle = app.clone();
    // Lock any active vault session before spawning blocking restore
    let _ = vault_service::lock_vault(&root, &state);
    tauri::async_runtime::spawn_blocking(move || {
        let temp_state = VaultSessionState::default();
        vault_service::import_workspace_backup_native(
            &root,
            &temp_state,
            std::path::Path::new(&source_path),
            move |progress| {
                let _ = emit_handle.emit("vault://import-progress", progress);
            },
        )
    })
    .await
    .map_err(|e| format!("Backup import task failed: {e}"))?
}
