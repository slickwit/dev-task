use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::Argon2;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use rand::{rngs::OsRng, RngCore};

const PAYLOAD_PREFIX: &str = "devtask-enc:v1:";
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;

fn derive_key(password: &str, salt: &[u8]) -> Result<[u8; 32], String> {
    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| format!("Key derivation failed: {e}"))?;
    Ok(key)
}

pub fn encrypt_text(plaintext: &str, password: &str) -> Result<String, String> {
    if password.is_empty() {
        return Err("Password cannot be empty.".to_string());
    }

    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    let key = derive_key(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize encryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|_| "Failed to encrypt note content.".to_string())?;

    Ok(format!(
        "{PAYLOAD_PREFIX}{}:{}:{}",
        BASE64.encode(salt),
        BASE64.encode(nonce_bytes),
        BASE64.encode(ciphertext)
    ))
}

pub fn decrypt_text(payload: &str, password: &str) -> Result<String, String> {
    if password.is_empty() {
        return Err("Password cannot be empty.".to_string());
    }

    let Some(body) = payload.strip_prefix(PAYLOAD_PREFIX) else {
        return Err("Unsupported or corrupted encrypted note format.".to_string());
    };

    let parts: Vec<&str> = body.split(':').collect();
    if parts.len() != 3 {
        return Err("Corrupted encrypted note payload.".to_string());
    }

    let salt = BASE64
        .decode(parts[0])
        .map_err(|_| "Invalid salt encoding.".to_string())?;
    let nonce_bytes = BASE64
        .decode(parts[1])
        .map_err(|_| "Invalid nonce encoding.".to_string())?;
    let ciphertext = BASE64
        .decode(parts[2])
        .map_err(|_| "Invalid ciphertext encoding.".to_string())?;

    if salt.len() != SALT_LEN || nonce_bytes.len() != NONCE_LEN {
        return Err("Invalid encrypted payload parameters.".to_string());
    }

    let key = derive_key(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize decryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let plaintext_bytes = cipher
        .decrypt(nonce, ciphertext.as_ref())
        .map_err(|_| "Incorrect password or corrupted note.".to_string())?;

    String::from_utf8(plaintext_bytes)
        .map_err(|_| "Decrypted note is not valid UTF-8.".to_string())
}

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_html_and_unicode_content() {
        let html = "<p>API_KEY=sk_live_12345 🔐</p><pre><code>const x = 42;</code></pre>";
        let encrypted = encrypt_text(html, "super-secret-pass").expect("encryption should succeed");
        assert!(encrypted.starts_with(PAYLOAD_PREFIX));
        assert!(!encrypted.contains("sk_live_12345"));

        let decrypted =
            decrypt_text(&encrypted, "super-secret-pass").expect("decryption should succeed");
        assert_eq!(decrypted, html);
    }

    #[test]
    fn rejects_wrong_password() {
        let encrypted = encrypt_text("<p>Secret</p>", "correct-horse").unwrap();
        let err = decrypt_text(&encrypted, "wrong-horse").unwrap_err();
        assert!(err.contains("Incorrect password"));
    }

    #[test]
    fn rejects_tampered_ciphertext() {
        let encrypted = encrypt_text("<p>Secret</p>", "pass1234").unwrap();
        let mut chars: Vec<char> = encrypted.chars().collect();
        let last = chars.len() - 1;
        chars[last] = if chars[last] == 'A' { 'B' } else { 'A' };
        let tampered: String = chars.into_iter().collect();
        assert!(decrypt_text(&tampered, "pass1234").is_err());
    }

    #[test]
    fn uses_unique_salt_and_nonce_per_encryption() {
        let a = encrypt_text("same text", "same pass").unwrap();
        let b = encrypt_text("same text", "same pass").unwrap();
        assert_ne!(a, b);
    }
}
