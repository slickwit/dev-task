use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use pbkdf2::pbkdf2_hmac;
use rand::{rngs::OsRng, RngCore};
use sha2::Sha256;

const PAYLOAD_PREFIX: &str = "devtask-enc:v2:";
const NATIVE_V1_PREFIX: &str = "devtask-enc:v1:";
const WEB_V1_PREFIX: &str = "devtask-enc-web:v1:";
const VAULT_FILE_MAGIC: &[u8; 8] = b"DTVAULT1";
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;
const KEY_LEN: usize = 32;
const ARGON2_MEMORY_KIB: u32 = 19 * 1024;
const ARGON2_ITERATIONS: u32 = 2;
const ARGON2_PARALLELISM: u32 = 1;
const LEGACY_PBKDF2_ITERATIONS: u32 = 100_000;

fn derive_argon2_key(password: &str, salt: &[u8]) -> Result<[u8; KEY_LEN], String> {
    let params = Params::new(
        ARGON2_MEMORY_KIB,
        ARGON2_ITERATIONS,
        ARGON2_PARALLELISM,
        Some(KEY_LEN),
    )
    .map_err(|e| format!("Key derivation parameters are invalid: {e}"))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = [0u8; KEY_LEN];
    argon2
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| format!("Key derivation failed: {e}"))?;
    Ok(key)
}

fn derive_legacy_native_key(password: &str, salt: &[u8]) -> Result<[u8; KEY_LEN], String> {
    let mut key = [0u8; KEY_LEN];
    Argon2::default()
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| format!("Key derivation failed: {e}"))?;
    Ok(key)
}

fn derive_legacy_web_key(password: &str, salt: &[u8]) -> [u8; KEY_LEN] {
    let mut key = [0u8; KEY_LEN];
    pbkdf2_hmac::<Sha256>(
        password.as_bytes(),
        salt,
        LEGACY_PBKDF2_ITERATIONS,
        &mut key,
    );
    key
}

pub fn encrypt_text(plaintext: &str, password: &str) -> Result<String, String> {
    if password.is_empty() {
        return Err("Password cannot be empty.".to_string());
    }

    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    encrypt_text_with_material(plaintext, password, &salt, &nonce_bytes)
}

fn encrypt_text_with_material(
    plaintext: &str,
    password: &str,
    salt: &[u8; SALT_LEN],
    nonce_bytes: &[u8; NONCE_LEN],
) -> Result<String, String> {
    let key = derive_argon2_key(password, salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize encryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(nonce_bytes);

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

    let (body, key_derivation) = if let Some(body) = payload.strip_prefix(PAYLOAD_PREFIX) {
        (body, derive_argon2_key as fn(&str, &[u8]) -> Result<[u8; KEY_LEN], String>)
    } else if let Some(body) = payload.strip_prefix(NATIVE_V1_PREFIX) {
        (
            body,
            derive_legacy_native_key as fn(&str, &[u8]) -> Result<[u8; KEY_LEN], String>,
        )
    } else if let Some(body) = payload.strip_prefix(WEB_V1_PREFIX) {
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

        let key = derive_legacy_web_key(password, &salt);
        let cipher = Aes256Gcm::new_from_slice(&key)
            .map_err(|_| "Failed to initialize decryption cipher.".to_string())?;
        let nonce = Nonce::from_slice(&nonce_bytes);
        let plaintext_bytes = cipher
            .decrypt(nonce, ciphertext.as_ref())
            .map_err(|_| "Incorrect password or corrupted note.".to_string())?;
        return String::from_utf8(plaintext_bytes)
            .map_err(|_| "Decrypted note is not valid UTF-8.".to_string());
    } else {
        return Err("Unsupported or corrupted encrypted note format.".to_string());
    };

    let parts: Vec<&str> = body.split(':').collect();
    if parts.len() != 3 {
        return Err("Corrupted encrypted note payload.".to_string());
    };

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

    let key = key_derivation(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize decryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let plaintext_bytes = cipher
        .decrypt(nonce, ciphertext.as_ref())
        .map_err(|_| "Incorrect password or corrupted note.".to_string())?;

    String::from_utf8(plaintext_bytes)
        .map_err(|_| "Decrypted note is not valid UTF-8.".to_string())
}

/// Encrypts arbitrary binary bytes into a compact `DTVAULT1 || salt || nonce || ciphertext` blob
/// using Argon2id + AES-256-GCM.
pub fn encrypt_bytes(plaintext: &[u8], password: &str) -> Result<Vec<u8>, String> {
    if password.is_empty() {
        return Err("Password cannot be empty.".to_string());
    }

    let mut salt = [0u8; SALT_LEN];
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce_bytes);

    let key = derive_argon2_key(password, &salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize encryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| "Failed to encrypt vault file.".to_string())?;

    let mut out = Vec::with_capacity(VAULT_FILE_MAGIC.len() + SALT_LEN + NONCE_LEN + ciphertext.len());
    out.extend_from_slice(VAULT_FILE_MAGIC);
    out.extend_from_slice(&salt);
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

/// Decrypts a binary `DTVAULT1` vault blob produced by [`encrypt_bytes`].
pub fn decrypt_bytes(blob: &[u8], password: &str) -> Result<Vec<u8>, String> {
    if password.is_empty() {
        return Err("Password cannot be empty.".to_string());
    }

    let header_len = VAULT_FILE_MAGIC.len() + SALT_LEN + NONCE_LEN;
    if blob.len() <= header_len || &blob[..VAULT_FILE_MAGIC.len()] != VAULT_FILE_MAGIC {
        return Err("Unsupported or corrupted vault file format.".to_string());
    }

    let salt_start = VAULT_FILE_MAGIC.len();
    let nonce_start = salt_start + SALT_LEN;
    let cipher_start = nonce_start + NONCE_LEN;

    let salt = &blob[salt_start..nonce_start];
    let nonce_bytes = &blob[nonce_start..cipher_start];
    let ciphertext = &blob[cipher_start..];

    let key = derive_argon2_key(password, salt)?;
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|_| "Failed to initialize decryption cipher.".to_string())?;
    let nonce = Nonce::from_slice(nonce_bytes);

    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| "Incorrect password or corrupted vault file.".to_string())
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

    #[test]
    fn emits_the_shared_browser_compatible_argon2id_format() {
        let salt = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
        let nonce = [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27];
        let payload = encrypt_text_with_material(
            "<p>shared format 🔐</p>",
            "fixture-password",
            &salt,
            &nonce,
        )
        .expect("encryption should succeed");

        assert_eq!(
            payload,
            "devtask-enc:v2:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:P2vvuVXoLtwV9Ze4Oje+40uLHBjnGsTYKlx87nCk7XM361fCq3i0vgw="
        );
    }

    #[test]
    fn decrypts_legacy_native_and_browser_payloads() {
        let native_v1 = "devtask-enc:v1:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:P2vvuVXoLtwV9Ze4Oje+40uLHBjnGsTYKlx87nCk7XM361fCq3i0vgw=";
        let browser_v1 = "devtask-enc-web:v1:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:YFJDSHNH45BSg954/LskbbxwoSVtTubyMcJYq60yvPa0nOIWPeRS6jY=";
        let salt = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

        assert_eq!(
            derive_legacy_native_key("fixture-password", &salt).unwrap(),
            derive_argon2_key("fixture-password", &salt).unwrap()
        );

        assert_eq!(
            decrypt_text(native_v1, "fixture-password").unwrap(),
            "<p>shared format 🔐</p>"
        );
        assert_eq!(
            decrypt_text(browser_v1, "fixture-password").unwrap(),
            "<p>shared format 🔐</p>"
        );
    }

    #[test]
    fn round_trips_binary_vault_bytes() {
        let payload = b"-----BEGIN OPENSSH PRIVATE KEY-----\n\x00\x01\x02\xffbinary-tail";
        let encrypted = encrypt_bytes(payload, "vault-pass-123").expect("encryption should succeed");
        assert!(encrypted.starts_with(VAULT_FILE_MAGIC));
        assert!(!encrypted.windows(7).any(|w| w == b"OPENSSH"));

        let decrypted = decrypt_bytes(&encrypted, "vault-pass-123").expect("decryption should succeed");
        assert_eq!(decrypted, payload);
        assert!(decrypt_bytes(&encrypted, "wrong-pass").is_err());
    }
}
