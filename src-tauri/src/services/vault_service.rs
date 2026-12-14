use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use keyring::{Entry, Error as KeyringError};
use rand::{rngs::OsRng, RngCore};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use crate::{
    models::app_state::VaultSessionState,
    services::crypto_service::{decrypt_bytes, decrypt_text, encrypt_bytes, encrypt_text},
};

const KEYRING_SERVICE: &str = "com.dev-task.app";
const KEYRING_VAULT_ACCOUNT: &str = "key-vault-master-key";
const VERIFIER_PLAINTEXT: &str = "devtask-vault-ok";
const MAX_TEXT_PREVIEW_BYTES: usize = 512 * 1024;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum VaultAuthMode {
    Machine,
    Custom,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultFolder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub created_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultFileEntry {
    pub id: String,
    pub name: String,
    pub folder_id: Option<String>,
    pub size_bytes: u64,
    pub extension: String,
    pub created_at: u64,
    pub updated_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultIndex {
    pub version: u32,
    pub auth_mode: VaultAuthMode,
    pub verifier: Option<String>,
    pub folders: Vec<VaultFolder>,
    pub files: Vec<VaultFileEntry>,
}

impl Default for VaultIndex {
    fn default() -> Self {
        Self {
            version: 1,
            auth_mode: VaultAuthMode::Machine,
            verifier: None,
            folders: Vec::new(),
            files: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
    pub auth_mode: VaultAuthMode,
    pub file_count: usize,
    pub folder_count: usize,
    pub has_unlocked_session: bool,
    pub vault_path: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultSnapshot {
    pub status: VaultStatus,
    pub folders: Vec<VaultFolder>,
    pub files: Vec<VaultFileEntry>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultFilePreview {
    pub is_text: bool,
    pub content: Option<String>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DroppedVaultFile {
    pub relative_folder: Vec<String>,
    pub name: String,
    pub content_base64: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultExportBundle {
    pub index: VaultIndex,
    pub blobs: HashMap<String, String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultExportProgress {
    pub current: usize,
    pub total: usize,
    pub stage: String,
    pub file_name: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeBackupImportResult {
    pub workspace_json: String,
    pub imported_vault_files: usize,
}

pub fn vault_root_dir(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("key-vault")
}

fn blobs_dir(root: &Path) -> PathBuf {
    root.join("blobs")
}

fn index_path(root: &Path) -> PathBuf {
    root.join("index.json")
}

fn unlocked_session_dir(root: &Path) -> PathBuf {
    root.join("unlocked-session")
}

fn staging_dir(root: &Path) -> PathBuf {
    root.join("staging")
}

fn staging_file_path(root: &Path, upload_id: &str) -> Result<PathBuf, String> {
    let safe_id = sanitize_safe_id(upload_id)?;
    Ok(staging_dir(root).join(format!("{safe_id}.tmp")))
}

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn generate_id(prefix: &str) -> String {
    let mut bytes = [0u8; 8];
    OsRng.fill_bytes(&mut bytes);
    let hex: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    format!("{prefix}-{hex}")
}

fn sanitize_safe_id(id: &str) -> Result<&str, String> {
    if id.is_empty()
        || !id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid vault item identifier.".to_string());
    }
    Ok(id)
}

fn sanitize_fs_name(name: &str, fallback: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '-',
            c if c.is_control() => '-',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.to_string()
    }
}

fn blob_path(root: &Path, id: &str) -> Result<PathBuf, String> {
    let safe_id = sanitize_safe_id(id)?;
    Ok(blobs_dir(root).join(format!("{safe_id}.dtvault")))
}

fn ensure_vault_dirs(root: &Path) -> Result<(), String> {
    fs::create_dir_all(blobs_dir(root))
        .map_err(|e| format!("Failed to create vault directory: {e}"))
}

fn load_index(root: &Path) -> Result<Option<VaultIndex>, String> {
    let path = index_path(root);
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read vault index: {e}"))?;
    let parsed: VaultIndex = serde_json::from_str(&raw)
        .map_err(|e| format!("Corrupted vault index: {e}"))?;
    Ok(Some(parsed))
}

fn save_index(root: &Path, index: &VaultIndex) -> Result<(), String> {
    ensure_vault_dirs(root)?;
    let raw = serde_json::to_string_pretty(index)
        .map_err(|e| format!("Failed to serialize vault index: {e}"))?;
    fs::write(index_path(root), raw).map_err(|e| format!("Failed to write vault index: {e}"))
}

fn get_or_create_machine_key() -> Result<String, String> {
    let entry = Entry::new(KEYRING_SERVICE, KEYRING_VAULT_ACCOUNT)
        .map_err(|e| format!("Could not access system credential store: {e}"))?;
    match entry.get_password() {
        Ok(secret) if !secret.is_empty() => Ok(secret),
        Ok(_) | Err(KeyringError::NoEntry) => {
            let mut key_bytes = [0u8; 32];
            OsRng.fill_bytes(&mut key_bytes);
            let secret: String = key_bytes.iter().map(|b| format!("{b:02x}")).collect();
            entry
                .set_password(&secret)
                .map_err(|e| format!("Could not save vault key to system credential store: {e}"))?;
            Ok(secret)
        }
        Err(e) => Err(format!("Could not read vault key from system credential store: {e}")),
    }
}

#[cfg(target_os = "windows")]
fn verify_machine_lock() -> Result<(), String> {
    use windows::{
        core::HSTRING,
        Security::Credentials::UI::{
            UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability,
        },
    };

    let availability = UserConsentVerifier::CheckAvailabilityAsync()
        .and_then(|op| op.get())
        .map_err(|e| format!("Could not check Windows lock verification: {e}"))?;

    if availability != UserConsentVerifierAvailability::Available {
        return Err(
            "Windows Hello / PIN / lock verification is not configured on this device. Please use a Custom Vault Password."
                .to_string(),
        );
    }

    let result = UserConsentVerifier::RequestVerificationAsync(&HSTRING::from(
        "Unlock DevTask~ Key Vault",
    ))
    .and_then(|op| op.get())
    .map_err(|e| format!("Windows lock verification failed: {e}"))?;

    if result == UserConsentVerificationResult::Verified {
        Ok(())
    } else {
        Err("Machine lock verification was cancelled or did not succeed.".to_string())
    }
}

#[cfg(not(target_os = "windows"))]
fn verify_machine_lock() -> Result<(), String> {
    Err("Machine lock verification is currently only supported on Windows. Please use a Custom Vault Password.".to_string())
}

fn require_unlocked_key(state: &VaultSessionState) -> Result<String, String> {
    state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .clone()
        .ok_or_else(|| "Key Vault is locked. Unlock it first.".to_string())
}

pub fn wipe_unlocked_session(root: &Path, state: &VaultSessionState) {
    let session_dir = unlocked_session_dir(root);
    if session_dir.exists() {
        let _ = fs::remove_dir_all(&session_dir);
    }
    let stage_dir = staging_dir(root);
    if stage_dir.exists() {
        let _ = fs::remove_dir_all(&stage_dir);
    }
    if let Ok(mut guard) = state.session_dir.lock() {
        *guard = None;
    }
}

pub fn get_status(root: &Path, state: &VaultSessionState) -> Result<VaultStatus, String> {
    let index_opt = load_index(root)?;
    let unlocked = state
        .unlocked_key
        .lock()
        .map_err(|_| "Vault session lock poisoned.".to_string())?
        .is_some();
    let has_unlocked_session = unlocked_session_dir(root).exists();

    match index_opt {
        Some(index) => Ok(VaultStatus {
            initialized: true,
            unlocked,
            auth_mode: index.auth_mode,
            file_count: index.files.len(),
            folder_count: index.folders.len(),
            has_unlocked_session,
            vault_path: root.to_string_lossy().to_string(),
        }),
        None => Ok(VaultStatus {
            initialized: false,
            unlocked: false,
            auth_mode: VaultAuthMode::Machine,
            file_count: 0,
            folder_count: 0,
            has_unlocked_session,
            vault_path: root.to_string_lossy().to_string(),
        }),
    }
}

pub fn unlock_vault(
    root: &Path,
    state: &VaultSessionState,
    password: Option<String>,
) -> Result<VaultSnapshot, String> {
    let index = match load_index(root)? {
        Some(existing) => existing,
        None => {
            let (auth_mode, key) = match password {
                Some(ref pw) if !pw.is_empty() => (VaultAuthMode::Custom, pw.clone()),
                Some(_) => return Err("Password cannot be empty.".to_string()),
                None => {
                    verify_machine_lock()?;
                    (VaultAuthMode::Machine, get_or_create_machine_key()?)
                }
            };
            let verifier = encrypt_text(VERIFIER_PLAINTEXT, &key)?;
            let fresh = VaultIndex {
                version: 1,
                auth_mode,
                verifier: Some(verifier),
                folders: Vec::new(),
                files: Vec::new(),
            };
            save_index(root, &fresh)?;
            fresh
        }
    };

    let key = match index.auth_mode {
        VaultAuthMode::Machine => {
            verify_machine_lock()?;
            get_or_create_machine_key()?
        }
        VaultAuthMode::Custom => {
            let pw = password.filter(|p| !p.is_empty()).ok_or_else(|| {
                "Enter your Key Vault password to unlock.".to_string()
            })?;
            pw
        }
    };

    if let Some(verifier) = &index.verifier {
        let decrypted = decrypt_text(verifier, &key)
            .map_err(|_| "Incorrect Key Vault password.".to_string())?;
        if decrypted != VERIFIER_PLAINTEXT {
            return Err("Incorrect Key Vault password.".to_string());
        }
    }

    {
        let mut guard = state
            .unlocked_key
            .lock()
            .map_err(|_| "Vault session lock poisoned.".to_string())?;
        *guard = Some(key);
    }

    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

pub fn verify_vault_auth(
    root: &Path,
    state: &VaultSessionState,
    password: Option<String>,
) -> Result<(), String> {
    let _ = require_unlocked_key(state)?;
    let index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized.".to_string())?;

    let key = match index.auth_mode {
        VaultAuthMode::Machine => {
            verify_machine_lock()?;
            get_or_create_machine_key()?
        }
        VaultAuthMode::Custom => password
            .filter(|p| !p.is_empty())
            .ok_or_else(|| "Enter your Key Vault password to continue.".to_string())?,
    };

    if let Some(verifier) = &index.verifier {
        let decrypted = decrypt_text(verifier, &key)
            .map_err(|_| "Incorrect Key Vault password.".to_string())?;
        if decrypted != VERIFIER_PLAINTEXT {
            return Err("Incorrect Key Vault password.".to_string());
        }
    }

    Ok(())
}

pub fn lock_vault(root: &Path, state: &VaultSessionState) -> Result<VaultStatus, String> {
    {
        let mut guard = state
            .unlocked_key
            .lock()
            .map_err(|_| "Vault session lock poisoned.".to_string())?;
        *guard = None;
    }
    wipe_unlocked_session(root, state);
    get_status(root, state)
}

pub fn change_auth_mode(
    root: &Path,
    state: &VaultSessionState,
    new_mode: VaultAuthMode,
    new_password: Option<String>,
) -> Result<VaultStatus, String> {
    let old_key = require_unlocked_key(state)?;
    let mut index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized yet.".to_string())?;

    let new_key = match new_mode {
        VaultAuthMode::Machine => {
            verify_machine_lock()?;
            get_or_create_machine_key()?
        }
        VaultAuthMode::Custom => new_password
            .filter(|p| !p.is_empty())
            .ok_or_else(|| "New custom password cannot be empty.".to_string())?,
    };

    for file in &index.files {
        let path = blob_path(root, &file.id)?;
        if path.exists() {
            let encrypted = fs::read(&path)
                .map_err(|e| format!("Failed to read encrypted file '{}': {e}", file.name))?;
            let plain = decrypt_bytes(&encrypted, &old_key)?;
            let re_encrypted = encrypt_bytes(&plain, &new_key)?;
            fs::write(&path, re_encrypted)
                .map_err(|e| format!("Failed to re-encrypt file '{}': {e}", file.name))?;
        }
    }

    index.auth_mode = new_mode;
    index.verifier = Some(encrypt_text(VERIFIER_PLAINTEXT, &new_key)?);
    save_index(root, &index)?;

    {
        let mut guard = state
            .unlocked_key
            .lock()
            .map_err(|_| "Vault session lock poisoned.".to_string())?;
        *guard = Some(new_key);
    }

    get_status(root, state)
}

pub fn get_snapshot(root: &Path, state: &VaultSessionState) -> Result<VaultSnapshot, String> {
    let _ = require_unlocked_key(state)?;
    let index = load_index(root)?.unwrap_or_default();
    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

pub fn create_folder(
    root: &Path,
    state: &VaultSessionState,
    name: String,
    parent_id: Option<String>,
) -> Result<VaultFolder, String> {
    let _ = require_unlocked_key(state)?;
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Folder name cannot be empty.".to_string());
    }
    let mut index = load_index(root)?.unwrap_or_default();
    if let Some(pid) = &parent_id {
        if !index.folders.iter().any(|f| &f.id == pid) {
            return Err("Parent folder not found.".to_string());
        }
    }
    let folder = VaultFolder {
        id: generate_id("vf"),
        name: sanitize_fs_name(trimmed, "New Folder"),
        parent_id,
        created_at: now_millis(),
    };
    index.folders.push(folder.clone());
    save_index(root, &index)?;
    Ok(folder)
}

pub fn rename_folder(
    root: &Path,
    state: &VaultSessionState,
    id: String,
    name: String,
) -> Result<(), String> {
    let _ = require_unlocked_key(state)?;
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Folder name cannot be empty.".to_string());
    }
    let mut index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized.".to_string())?;
    let folder = index
        .folders
        .iter_mut()
        .find(|f| f.id == id)
        .ok_or_else(|| "Folder not found.".to_string())?;
    folder.name = sanitize_fs_name(trimmed, "Folder");
    save_index(root, &index)
}

pub fn delete_folder(root: &Path, state: &VaultSessionState, id: String) -> Result<(), String> {
    let _ = require_unlocked_key(state)?;
    let mut index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized.".to_string())?;

    let mut to_remove: HashSet<String> = HashSet::new();
    to_remove.insert(id);
    loop {
        let before = to_remove.len();
        for folder in &index.folders {
            if let Some(pid) = &folder.parent_id {
                if to_remove.contains(pid) {
                    to_remove.insert(folder.id.clone());
                }
            }
        }
        if to_remove.len() == before {
            break;
        }
    }

    for file in &index.files {
        if file
            .folder_id
            .as_ref()
            .is_some_and(|fid| to_remove.contains(fid))
        {
            if let Ok(p) = blob_path(root, &file.id) {
                let _ = fs::remove_file(p);
            }
        }
    }

    index.files.retain(|f| {
        !f.folder_id
            .as_ref()
            .is_some_and(|fid| to_remove.contains(fid))
    });
    index.folders.retain(|f| !to_remove.contains(&f.id));
    save_index(root, &index)
}

fn import_single_file_with_key(
    root: &Path,
    index: &mut VaultIndex,
    key: &str,
    src_path: &Path,
    folder_id: Option<String>,
) -> Result<VaultFileEntry, String> {
    let metadata = fs::metadata(src_path)
        .map_err(|e| format!("Failed to read '{}': {e}", src_path.display()))?;
    if !metadata.is_file() {
        return Err(format!("'{}' is not a file.", src_path.display()));
    }
    let bytes = fs::read(src_path)
        .map_err(|e| format!("Failed to read '{}': {e}", src_path.display()))?;
    let encrypted = encrypt_bytes(&bytes, key)?;
    let id = generate_id("vk");
    let dest = blob_path(root, &id)?;
    ensure_vault_dirs(root)?;
    fs::write(&dest, encrypted)
        .map_err(|e| format!("Failed to store encrypted file: {e}"))?;

    let name = src_path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "key-file".to_string());
    let extension = src_path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let now = now_millis();

    let entry = VaultFileEntry {
        id,
        name: sanitize_fs_name(&name, "key-file"),
        folder_id,
        size_bytes: bytes.len() as u64,
        extension,
        created_at: now,
        updated_at: now,
    };
    index.files.push(entry.clone());
    Ok(entry)
}

pub fn import_files(
    root: &Path,
    state: &VaultSessionState,
    paths: Vec<String>,
    folder_id: Option<String>,
) -> Result<Vec<VaultFileEntry>, String> {
    let key = require_unlocked_key(state)?;
    let mut index = load_index(root)?.unwrap_or_default();
    if let Some(fid) = &folder_id {
        if !index.folders.iter().any(|f| &f.id == fid) {
            return Err("Target folder not found.".to_string());
        }
    }

    let mut imported = Vec::with_capacity(paths.len());
    for raw_path in paths {
        let entry = import_single_file_with_key(
            root,
            &mut index,
            &key,
            Path::new(&raw_path),
            folder_id.clone(),
        )?;
        imported.push(entry);
    }
    save_index(root, &index)?;
    Ok(imported)
}

fn import_dir_recursive(
    root: &Path,
    index: &mut VaultIndex,
    key: &str,
    dir: &Path,
    parent_folder_id: Option<String>,
) -> Result<(), String> {
    let folder_name = dir
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Imported Folder".to_string());
    let folder = VaultFolder {
        id: generate_id("vf"),
        name: sanitize_fs_name(&folder_name, "Imported Folder"),
        parent_id: parent_folder_id,
        created_at: now_millis(),
    };
    let current_folder_id = folder.id.clone();
    index.folders.push(folder);

    let entries = fs::read_dir(dir)
        .map_err(|e| format!("Failed to read directory '{}': {e}", dir.display()))?;
    for entry_res in entries {
        let entry = entry_res.map_err(|e| format!("Directory entry error: {e}"))?;
        let path = entry.path();
        if path.is_dir() {
            import_dir_recursive(root, index, key, &path, Some(current_folder_id.clone()))?;
        } else if path.is_file() {
            import_single_file_with_key(
                root,
                index,
                key,
                &path,
                Some(current_folder_id.clone()),
            )?;
        }
    }
    Ok(())
}

pub fn import_directory(
    root: &Path,
    state: &VaultSessionState,
    dir_path: String,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let key = require_unlocked_key(state)?;
    let dir = Path::new(&dir_path);
    if !dir.is_dir() {
        return Err("Selected path is not a folder.".to_string());
    }
    let mut index = load_index(root)?.unwrap_or_default();
    import_dir_recursive(root, &mut index, &key, dir, parent_folder_id)?;
    save_index(root, &index)?;
    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

fn ensure_folder_path(
    index: &mut VaultIndex,
    parent_folder_id: Option<String>,
    relative_folder: &[String],
) -> Option<String> {
    let mut current_parent = parent_folder_id;
    for raw_segment in relative_folder {
        let segment = sanitize_fs_name(raw_segment, "Folder");
        if let Some(existing) = index
            .folders
            .iter()
            .find(|f| f.parent_id == current_parent && f.name == segment)
        {
            current_parent = Some(existing.id.clone());
        } else {
            let folder = VaultFolder {
                id: generate_id("vf"),
                name: segment,
                parent_id: current_parent.clone(),
                created_at: now_millis(),
            };
            let new_id = folder.id.clone();
            index.folders.push(folder);
            current_parent = Some(new_id);
        }
    }
    current_parent
}

pub fn import_dropped_entries(
    root: &Path,
    state: &VaultSessionState,
    entries: Vec<DroppedVaultFile>,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let key = require_unlocked_key(state)?;
    let mut index = load_index(root)?.unwrap_or_default();
    if let Some(fid) = &parent_folder_id {
        if !index.folders.iter().any(|f| &f.id == fid) {
            return Err("Target folder not found.".to_string());
        }
    }

    ensure_vault_dirs(root)?;
    let now = now_millis();

    for entry in entries {
        let raw_bytes = BASE64
            .decode(&entry.content_base64)
            .map_err(|_| format!("Invalid file payload for '{}'.", entry.name))?;
        let target_folder_id =
            ensure_folder_path(&mut index, parent_folder_id.clone(), &entry.relative_folder);
        let encrypted = encrypt_bytes(&raw_bytes, &key)?;
        let id = generate_id("vk");
        let dest = blob_path(root, &id)?;
        fs::write(&dest, encrypted)
            .map_err(|e| format!("Failed to store encrypted file '{}': {e}", entry.name))?;

        let safe_name = sanitize_fs_name(&entry.name, "key-file");
        let extension = Path::new(&safe_name)
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();

        index.files.push(VaultFileEntry {
            id,
            name: safe_name,
            folder_id: target_folder_id,
            size_bytes: raw_bytes.len() as u64,
            extension,
            created_at: now,
            updated_at: now,
        });
    }

    save_index(root, &index)?;
    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

pub fn import_paths(
    root: &Path,
    state: &VaultSessionState,
    paths: Vec<String>,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let key = require_unlocked_key(state)?;
    let mut index = load_index(root)?.unwrap_or_default();
    if let Some(fid) = &parent_folder_id {
        if !index.folders.iter().any(|f| &f.id == fid) {
            return Err("Target folder not found.".to_string());
        }
    }

    for raw_path in paths {
        let p = Path::new(&raw_path);
        if p.is_dir() {
            import_dir_recursive(root, &mut index, &key, p, parent_folder_id.clone())?;
        } else if p.is_file() {
            import_single_file_with_key(root, &mut index, &key, p, parent_folder_id.clone())?;
        }
    }

    save_index(root, &index)?;
    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

pub fn begin_drop_upload(root: &Path, state: &VaultSessionState) -> Result<String, String> {
    let _ = require_unlocked_key(state)?;
    fs::create_dir_all(staging_dir(root))
        .map_err(|e| format!("Failed to create staging directory: {e}"))?;
    let upload_id = generate_id("up");
    let path = staging_file_path(root, &upload_id)?;
    fs::File::create(&path).map_err(|e| format!("Failed to initialize staged upload: {e}"))?;
    Ok(upload_id)
}

pub fn append_drop_chunk(
    root: &Path,
    state: &VaultSessionState,
    upload_id: &str,
    chunk_base64: &str,
) -> Result<(), String> {
    use std::io::Write;
    let _ = require_unlocked_key(state)?;
    let path = staging_file_path(root, upload_id)?;
    let bytes = BASE64
        .decode(chunk_base64)
        .map_err(|_| "Invalid upload chunk encoding.".to_string())?;
    let mut file = fs::OpenOptions::new()
        .append(true)
        .open(&path)
        .map_err(|e| format!("Failed to open staged upload: {e}"))?;
    file.write_all(&bytes)
        .map_err(|e| format!("Failed to write upload chunk: {e}"))
}

pub fn abort_drop_upload(root: &Path, upload_id: &str) {
    if let Ok(path) = staging_file_path(root, upload_id) {
        let _ = fs::remove_file(path);
    }
}

pub fn finish_drop_upload(
    root: &Path,
    state: &VaultSessionState,
    upload_id: &str,
    relative_folder: Vec<String>,
    name: String,
    parent_folder_id: Option<String>,
) -> Result<VaultSnapshot, String> {
    let key = require_unlocked_key(state)?;
    let staged_path = staging_file_path(root, upload_id)?;
    let raw_bytes = fs::read(&staged_path)
        .map_err(|e| format!("Failed to read staged file '{name}': {e}"))?;
    let _ = fs::remove_file(&staged_path);

    let mut index = load_index(root)?.unwrap_or_default();
    if let Some(fid) = &parent_folder_id {
        if !index.folders.iter().any(|f| &f.id == fid) {
            return Err("Target folder not found.".to_string());
        }
    }

    ensure_vault_dirs(root)?;
    let target_folder_id = ensure_folder_path(&mut index, parent_folder_id, &relative_folder);
    let encrypted = encrypt_bytes(&raw_bytes, &key)?;
    let id = generate_id("vk");
    let dest = blob_path(root, &id)?;
    fs::write(&dest, encrypted)
        .map_err(|e| format!("Failed to store encrypted file '{name}': {e}"))?;

    let safe_name = sanitize_fs_name(&name, "key-file");
    let extension = Path::new(&safe_name)
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let now = now_millis();

    index.files.push(VaultFileEntry {
        id,
        name: safe_name,
        folder_id: target_folder_id,
        size_bytes: raw_bytes.len() as u64,
        extension,
        created_at: now,
        updated_at: now,
    });

    save_index(root, &index)?;
    let status = get_status(root, state)?;
    Ok(VaultSnapshot {
        status,
        folders: index.folders,
        files: index.files,
    })
}

pub fn read_file_text_preview(
    root: &Path,
    state: &VaultSessionState,
    id: String,
) -> Result<VaultFilePreview, String> {
    let key = require_unlocked_key(state)?;
    let path = blob_path(root, &id)?;
    let encrypted =
        fs::read(&path).map_err(|e| format!("Encrypted file not found on disk: {e}"))?;
    let plain = decrypt_bytes(&encrypted, &key)?;
    if plain.len() > MAX_TEXT_PREVIEW_BYTES {
        return Ok(VaultFilePreview {
            is_text: false,
            content: None,
        });
    }
    match String::from_utf8(plain) {
        Ok(text) => Ok(VaultFilePreview {
            is_text: true,
            content: Some(text),
        }),
        Err(_) => Ok(VaultFilePreview {
            is_text: false,
            content: None,
        }),
    }
}

pub fn export_decrypted_file(
    root: &Path,
    state: &VaultSessionState,
    id: String,
    dest_path: String,
) -> Result<(), String> {
    let key = require_unlocked_key(state)?;
    let path = blob_path(root, &id)?;
    let encrypted =
        fs::read(&path).map_err(|e| format!("Encrypted file not found on disk: {e}"))?;
    let plain = decrypt_bytes(&encrypted, &key)?;
    fs::write(&dest_path, plain).map_err(|e| format!("Failed to write decrypted file: {e}"))
}

pub fn delete_file(root: &Path, state: &VaultSessionState, id: String) -> Result<(), String> {
    let _ = require_unlocked_key(state)?;
    let mut index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized.".to_string())?;
    if let Ok(path) = blob_path(root, &id) {
        if path.exists() {
            let _ = fs::remove_file(path);
        }
    }
    index.files.retain(|f| f.id != id);
    save_index(root, &index)
}

fn folder_relative_path(
    folder_id: Option<&str>,
    folder_map: &HashMap<&str, &VaultFolder>,
) -> PathBuf {
    let mut parts = Vec::new();
    let mut current = folder_id;
    let mut guard = 0usize;
    while let Some(fid) = current {
        if guard > 64 {
            break;
        }
        guard += 1;
        if let Some(folder) = folder_map.get(fid) {
            parts.push(sanitize_fs_name(&folder.name, "folder"));
            current = folder.parent_id.as_deref();
        } else {
            break;
        }
    }
    parts.reverse();
    let mut out = PathBuf::new();
    for p in parts {
        out.push(p);
    }
    out
}

pub fn prepare_unlocked_file_location(
    root: &Path,
    state: &VaultSessionState,
    file_id: Option<String>,
    folder_id: Option<String>,
) -> Result<String, String> {
    let key = require_unlocked_key(state)?;
    let index = load_index(root)?
        .ok_or_else(|| "Key Vault is not initialized.".to_string())?;

    wipe_unlocked_session(root, state);
    let session_root = unlocked_session_dir(root);
    fs::create_dir_all(&session_root)
        .map_err(|e| format!("Failed to create unlocked session folder: {e}"))?;

    let folder_map: HashMap<&str, &VaultFolder> =
        index.folders.iter().map(|f| (f.id.as_str(), f)).collect();

    let mut allowed_folders: Option<HashSet<String>> = None;
    if let Some(target_fid) = &folder_id {
        let mut set = HashSet::new();
        set.insert(target_fid.clone());
        loop {
            let before = set.len();
            for folder in &index.folders {
                if let Some(pid) = &folder.parent_id {
                    if set.contains(pid) {
                        set.insert(folder.id.clone());
                    }
                }
            }
            if set.len() == before {
                break;
            }
        }
        allowed_folders = Some(set);
    }

    let mut revealed_target = session_root.clone();
    for file in &index.files {
        if let Some(target_file_id) = &file_id {
            if &file.id != target_file_id {
                continue;
            }
        } else if let Some(allowed) = &allowed_folders {
            let in_scope = file
                .folder_id
                .as_ref()
                .is_some_and(|fid| allowed.contains(fid));
            if !in_scope {
                continue;
            }
        }

        let rel_dir = folder_relative_path(file.folder_id.as_deref(), &folder_map);
        let dest_dir = session_root.join(&rel_dir);
        fs::create_dir_all(&dest_dir)
            .map_err(|e| format!("Failed to prepare unlocked subfolder: {e}"))?;

        let safe_name = sanitize_fs_name(&file.name, "key-file");
        let dest_file = dest_dir.join(&safe_name);
        let src_blob = blob_path(root, &file.id)?;
        let encrypted = fs::read(&src_blob)
            .map_err(|e| format!("Failed to read encrypted file '{}': {e}", file.name))?;
        let plain = decrypt_bytes(&encrypted, &key)?;
        fs::write(&dest_file, plain)
            .map_err(|e| format!("Failed to write unlocked file '{}': {e}", file.name))?;

        if file_id.is_some() {
            revealed_target = dest_file;
        }
    }

    if let Some(fid) = &folder_id {
        if file_id.is_none() {
            let rel = folder_relative_path(Some(fid.as_str()), &folder_map);
            let candidate = session_root.join(rel);
            if candidate.exists() {
                revealed_target = candidate;
            }
        }
    }

    if let Ok(mut guard) = state.session_dir.lock() {
        *guard = Some(session_root);
    }

    Ok(revealed_target.to_string_lossy().to_string())
}

pub fn export_encrypted_bundle(root: &Path) -> Result<Option<VaultExportBundle>, String> {
    let Some(index) = load_index(root)? else {
        return Ok(None);
    };
    let mut blobs = HashMap::new();
    for file in &index.files {
        let path = blob_path(root, &file.id)?;
        if path.exists() {
            let bytes = fs::read(&path)
                .map_err(|e| format!("Failed to read vault blob '{}': {e}", file.id))?;
            blobs.insert(file.id.clone(), BASE64.encode(bytes));
        }
    }
    Ok(Some(VaultExportBundle { index, blobs }))
}

pub fn write_workspace_backup_streaming<F>(
    root: &Path,
    target_path: &Path,
    workspace_json: &str,
    include_key_vault: bool,
    mut on_progress: F,
) -> Result<usize, String>
where
    F: FnMut(VaultExportProgress),
{
    use std::io::{BufWriter, Write};

    let trimmed = workspace_json.trim_end();
    if !trimmed.ends_with('}') {
        return Err("Invalid workspace backup payload.".to_string());
    }

    let index_opt = if include_key_vault {
        load_index(root)?
    } else {
        None
    };

    let out_file = fs::File::create(target_path)
        .map_err(|e| format!("Failed to create backup file: {e}"))?;
    let mut writer = BufWriter::with_capacity(256 * 1024, out_file);

    let Some(index) = index_opt else {
        on_progress(VaultExportProgress {
            current: 1,
            total: 1,
            stage: "writing".to_string(),
            file_name: None,
        });
        writer
            .write_all(trimmed.as_bytes())
            .map_err(|e| format!("Failed to write backup file: {e}"))?;
        writer
            .flush()
            .map_err(|e| format!("Failed to flush backup file: {e}"))?;
        on_progress(VaultExportProgress {
            current: 1,
            total: 1,
            stage: "done".to_string(),
            file_name: None,
        });
        return Ok(0);
    };

    let total = index.files.len().max(1);
    on_progress(VaultExportProgress {
        current: 0,
        total,
        stage: "writing".to_string(),
        file_name: None,
    });

    // Write base workspace JSON without its closing '}'
    writer
        .write_all(&trimmed.as_bytes()[..trimmed.len() - 1])
        .map_err(|e| format!("Failed to write backup header: {e}"))?;
    writer
        .write_all(b",\n  \"keyVault\": {\n    \"index\": ")
        .map_err(|e| format!("Failed to write vault index prefix: {e}"))?;
    serde_json::to_writer(&mut writer, &index)
        .map_err(|e| format!("Failed to serialize vault index: {e}"))?;
    writer
        .write_all(b",\n    \"blobs\": {")
        .map_err(|e| format!("Failed to write vault blobs prefix: {e}"))?;

    let mut written_blobs = 0usize;
    for (idx, file) in index.files.iter().enumerate() {
        on_progress(VaultExportProgress {
            current: idx + 1,
            total,
            stage: "vault".to_string(),
            file_name: Some(file.name.clone()),
        });
        let path = blob_path(root, &file.id)?;
        if path.exists() {
            let bytes = fs::read(&path)
                .map_err(|e| format!("Failed to read vault blob '{}': {e}", file.name))?;
            let encoded = BASE64.encode(bytes);
            if written_blobs > 0 {
                writer
                    .write_all(b",")
                    .map_err(|e| format!("Failed to write separator: {e}"))?;
            }
            let key_json = serde_json::to_string(&file.id)
                .map_err(|e| format!("Failed to encode blob id: {e}"))?;
            writer
                .write_all(key_json.as_bytes())
                .and_then(|()| writer.write_all(b":\""))
                .and_then(|()| writer.write_all(encoded.as_bytes()))
                .and_then(|()| writer.write_all(b"\""))
                .map_err(|e| format!("Failed to write vault blob '{}': {e}", file.name))?;
            written_blobs += 1;
        }
    }

    writer
        .write_all(b"}\n  }\n}\n")
        .map_err(|e| format!("Failed to finalize backup file: {e}"))?;
    writer
        .flush()
        .map_err(|e| format!("Failed to flush backup file: {e}"))?;

    on_progress(VaultExportProgress {
        current: total,
        total,
        stage: "done".to_string(),
        file_name: None,
    });

    Ok(written_blobs)
}

pub fn import_encrypted_bundle(
    root: &Path,
    state: &VaultSessionState,
    bundle: VaultExportBundle,
) -> Result<VaultStatus, String> {
    let _ = lock_vault(root, state)?;
    ensure_vault_dirs(root)?;

    for file in &bundle.index.files {
        let encoded = bundle
            .blobs
            .get(&file.id)
            .ok_or_else(|| format!("Backup is missing encrypted blob for '{}'.", file.name))?;
        let bytes = BASE64
            .decode(encoded)
            .map_err(|_| format!("Invalid encrypted blob encoding for '{}'.", file.name))?;
        let dest = blob_path(root, &file.id)?;
        fs::write(&dest, bytes)
            .map_err(|e| format!("Failed to restore vault file '{}': {e}", file.name))?;
    }

    save_index(root, &bundle.index)?;
    get_status(root, state)
}

pub fn import_workspace_backup_native<F>(
    root: &Path,
    state: &VaultSessionState,
    source_path: &Path,
    mut on_progress: F,
) -> Result<NativeBackupImportResult, String>
where
    F: FnMut(VaultExportProgress),
{
    use std::io::BufReader;

    on_progress(VaultExportProgress {
        current: 0,
        total: 1,
        stage: "reading".to_string(),
        file_name: None,
    });

    let file = fs::File::open(source_path)
        .map_err(|e| format!("Failed to open backup file: {e}"))?;
    let reader = BufReader::with_capacity(256 * 1024, file);
    let mut value: serde_json::Value = serde_json::from_reader(reader)
        .map_err(|_| "Selected file is not valid JSON.".to_string())?;

    let obj = value
        .as_object_mut()
        .ok_or_else(|| "File does not match the DevTask~ backup format.".to_string())?;

    let mut imported_vault_files = 0usize;
    if let Some(vault_val) = obj.remove("keyVault") {
        if !vault_val.is_null() {
            let bundle: VaultExportBundle = serde_json::from_value(vault_val)
                .map_err(|_| "Backup contains an invalid Key Vault section.".to_string())?;

            let _ = lock_vault(root, state)?;
            ensure_vault_dirs(root)?;

            let total = bundle.index.files.len().max(1);
            for (idx, entry) in bundle.index.files.iter().enumerate() {
                on_progress(VaultExportProgress {
                    current: idx + 1,
                    total,
                    stage: "vault".to_string(),
                    file_name: Some(entry.name.clone()),
                });
                let encoded = bundle.blobs.get(&entry.id).ok_or_else(|| {
                    format!("Backup is missing encrypted blob for '{}'.", entry.name)
                })?;
                let bytes = BASE64.decode(encoded).map_err(|_| {
                    format!("Invalid encrypted blob encoding for '{}'.", entry.name)
                })?;
                let dest = blob_path(root, &entry.id)?;
                fs::write(&dest, bytes)
                    .map_err(|e| format!("Failed to restore vault file '{}': {e}", entry.name))?;
                imported_vault_files += 1;
            }
            save_index(root, &bundle.index)?;
        }
    }

    let workspace_json = serde_json::to_string(&value)
        .map_err(|e| format!("Failed to serialize workspace data: {e}"))?;

    on_progress(VaultExportProgress {
        current: 1,
        total: 1,
        stage: "done".to_string(),
        file_name: None,
    });

    Ok(NativeBackupImportResult {
        workspace_json,
        imported_vault_files,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_vault_root(name: &str) -> PathBuf {
        let mut dir = std::env::temp_dir();
        dir.push(format!("devtask-vault-test-{name}-{}", now_millis()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn custom_password_vault_round_trips_files_folders_and_export() {
        let root = temp_vault_root("roundtrip");
        let state = VaultSessionState::default();

        let snap = unlock_vault(&root, &state, Some("master-pass-1".to_string())).unwrap();
        assert!(snap.status.unlocked);
        assert_eq!(snap.status.auth_mode, VaultAuthMode::Custom);

        let folder = create_folder(&root, &state, "SSH Keys".to_string(), None).unwrap();
        let src_file = root.join("id_ed25519.pem");
        fs::write(&src_file, b"-----BEGIN OPENSSH PRIVATE KEY-----\nsecret-key\n").unwrap();

        let imported = import_files(
            &root,
            &state,
            vec![src_file.to_string_lossy().to_string()],
            Some(folder.id.clone()),
        )
        .unwrap();
        assert_eq!(imported.len(), 1);

        let preview = read_file_text_preview(&root, &state, imported[0].id.clone()).unwrap();
        assert!(preview.is_text);
        assert!(preview.content.unwrap().contains("secret-key"));

        let revealed = prepare_unlocked_file_location(
            &root,
            &state,
            Some(imported[0].id.clone()),
            None,
        )
        .unwrap();
        assert!(Path::new(&revealed).exists());

        let bundle = export_encrypted_bundle(&root).unwrap().unwrap();
        assert_eq!(bundle.index.files.len(), 1);
        assert_eq!(bundle.blobs.len(), 1);

        lock_vault(&root, &state).unwrap();
        assert!(!unlocked_session_dir(&root).exists());
        assert!(unlock_vault(&root, &state, Some("wrong-pass".to_string())).is_err());

        let _ = fs::remove_dir_all(&root);
    }
}
