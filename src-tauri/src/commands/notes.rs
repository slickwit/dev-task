use crate::services::crypto_service::{decrypt_text, encrypt_text};

#[tauri::command]
pub async fn encrypt_note(plaintext: String, password: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || encrypt_text(&plaintext, &password))
        .await
        .map_err(|e| format!("Encryption task failed: {e}"))?
}

#[tauri::command]
pub async fn decrypt_note(payload: String, password: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || decrypt_text(&payload, &password))
        .await
        .map_err(|e| format!("Decryption task failed: {e}"))?
}
