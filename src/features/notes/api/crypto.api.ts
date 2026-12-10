import { invoke, isTauri } from "@tauri-apps/api/core";

const WEB_PAYLOAD_PREFIX = "devtask-enc-web:v1:";
const SALT_LEN = 16;
const NONCE_LEN = 12;

function bytesToBase64(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
}

function base64ToBytes(encoded: string): Uint8Array<ArrayBuffer> {
	const binary = atob(encoded);
	const buffer = new ArrayBuffer(binary.length);
	const bytes = new Uint8Array(buffer);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

async function deriveWebKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
	const encoder = new TextEncoder();
	const keyMaterial = await crypto.subtle.importKey(
		"raw",
		encoder.encode(password),
		"PBKDF2",
		false,
		["deriveKey"],
	);
	return crypto.subtle.deriveKey(
		{
			name: "PBKDF2",
			salt,
			iterations: 100_000,
			hash: "SHA-256",
		},
		keyMaterial,
		{ name: "AES-GCM", length: 256 },
		false,
		["encrypt", "decrypt"],
	);
}

async function encryptWeb(plaintext: string, password: string): Promise<string> {
	if (!password) {
		throw new Error("Password cannot be empty.");
	}
	const salt = new Uint8Array(new ArrayBuffer(SALT_LEN));
	const nonce = new Uint8Array(new ArrayBuffer(NONCE_LEN));
	crypto.getRandomValues(salt);
	crypto.getRandomValues(nonce);

	const key = await deriveWebKey(password, salt);
	const cipherBuffer = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv: nonce },
		key,
		new TextEncoder().encode(plaintext),
	);

	return `${WEB_PAYLOAD_PREFIX}${bytesToBase64(salt)}:${bytesToBase64(nonce)}:${bytesToBase64(new Uint8Array(cipherBuffer))}`;
}

async function decryptWeb(payload: string, password: string): Promise<string> {
	if (!password) {
		throw new Error("Password cannot be empty.");
	}
	if (!payload.startsWith(WEB_PAYLOAD_PREFIX)) {
		throw new Error("Unsupported or corrupted encrypted note format.");
	}

	const parts = payload.slice(WEB_PAYLOAD_PREFIX.length).split(":");
	if (parts.length !== 3) {
		throw new Error("Corrupted encrypted note payload.");
	}

	const salt = base64ToBytes(parts[0]);
	const nonce = base64ToBytes(parts[1]);
	const ciphertext = base64ToBytes(parts[2]);

	if (salt.length !== SALT_LEN || nonce.length !== NONCE_LEN) {
		throw new Error("Invalid encrypted payload parameters.");
	}

	const key = await deriveWebKey(password, salt);
	try {
		const decrypted = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: nonce },
			key,
			ciphertext,
		);
		return new TextDecoder().decode(decrypted);
	}
	catch {
		throw new Error("Incorrect password or corrupted note.");
	}
}

/**
 * Encrypts note HTML using native Rust AES-256-GCM + Argon2id in Tauri,
 * with a Web Crypto AES-256-GCM fallback for browser preview and tests.
 */
export async function encryptNoteContent(plaintext: string, password: string): Promise<string> {
	if (isTauri()) {
		return invoke<string>("encrypt_note", { plaintext, password });
	}
	return encryptWeb(plaintext, password);
}

/**
 * Decrypts a previously encrypted note payload using the matching password.
 */
export async function decryptNoteContent(payload: string, password: string): Promise<string> {
	if (isTauri()) {
		return invoke<string>("decrypt_note", { payload, password });
	}
	return decryptWeb(payload, password);
}
