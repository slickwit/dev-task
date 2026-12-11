import { invoke, isTauri } from "@tauri-apps/api/core";
import { argon2id } from "hash-wasm";

const PAYLOAD_PREFIX = "devtask-enc:v2:";
const NATIVE_V1_PREFIX = "devtask-enc:v1:";
const WEB_V1_PREFIX = "devtask-enc-web:v1:";
const SALT_LEN = 16;
const NONCE_LEN = 12;
const KEY_LEN = 32;
const ARGON2_MEMORY_KIB = 19 * 1024;
const ARGON2_ITERATIONS = 2;
const ARGON2_PARALLELISM = 1;
const LEGACY_PBKDF2_ITERATIONS = 100_000;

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

async function deriveArgon2Key(password: string, salt: Uint8Array): Promise<CryptoKey> {
	const rawKey = await argon2id({
		password: new TextEncoder().encode(password),
		salt,
		iterations: ARGON2_ITERATIONS,
		parallelism: ARGON2_PARALLELISM,
		memorySize: ARGON2_MEMORY_KIB,
		hashLength: KEY_LEN,
		outputType: "binary",
	});
	const keyBytes = new Uint8Array(new ArrayBuffer(rawKey.length));
	keyBytes.set(rawKey);
	return crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function deriveLegacyWebKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
	const keyMaterial = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveKey"],
	);
	return crypto.subtle.deriveKey(
		{
			name: "PBKDF2",
			salt,
			iterations: LEGACY_PBKDF2_ITERATIONS,
			hash: "SHA-256",
		},
		keyMaterial,
		{ name: "AES-GCM", length: 256 },
		false,
		["decrypt"],
	);
}

function encodePayload(prefix: string, salt: Uint8Array, nonce: Uint8Array, ciphertext: Uint8Array): string {
	return `${prefix}${bytesToBase64(salt)}:${bytesToBase64(nonce)}:${bytesToBase64(ciphertext)}`;
}

async function encryptWeb(plaintext: string, password: string): Promise<string> {
	if (!password) {
		throw new Error("Password cannot be empty.");
	}
	const salt = new Uint8Array(new ArrayBuffer(SALT_LEN));
	const nonce = new Uint8Array(new ArrayBuffer(NONCE_LEN));
	crypto.getRandomValues(salt);
	crypto.getRandomValues(nonce);

	const key = await deriveArgon2Key(password, salt);
	const cipherBuffer = await crypto.subtle.encrypt(
		{ name: "AES-GCM", iv: nonce },
		key,
		new TextEncoder().encode(plaintext),
	);

	return encodePayload(PAYLOAD_PREFIX, salt, nonce, new Uint8Array(cipherBuffer));
}

async function decryptWeb(payload: string, password: string): Promise<string> {
	if (!password) {
		throw new Error("Password cannot be empty.");
	}

	let prefix: string;
	let legacyWeb = false;
	if (payload.startsWith(PAYLOAD_PREFIX)) {
		prefix = PAYLOAD_PREFIX;
	}
	else if (payload.startsWith(NATIVE_V1_PREFIX)) {
		prefix = NATIVE_V1_PREFIX;
	}
	else if (payload.startsWith(WEB_V1_PREFIX)) {
		prefix = WEB_V1_PREFIX;
		legacyWeb = true;
	}
	else {
		throw new Error("Unsupported or corrupted encrypted note format.");
	}

	const parts = payload.slice(prefix.length).split(":");
	if (parts.length !== 3) {
		throw new Error("Corrupted encrypted note payload.");
	}

	const salt = base64ToBytes(parts[0]);
	const nonce = base64ToBytes(parts[1]);
	const ciphertext = base64ToBytes(parts[2]);
	if (salt.length !== SALT_LEN || nonce.length !== NONCE_LEN) {
		throw new Error("Invalid encrypted payload parameters.");
	}

	const key = legacyWeb
		? await deriveLegacyWebKey(password, salt)
		: await deriveArgon2Key(password, salt);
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
 * Encrypt note HTML in Tauri with native AES-256-GCM + Argon2id, or use the
 * matching Web Crypto and Argon2id implementation in browser preview/tests.
 */
export async function encryptNoteContent(plaintext: string, password: string): Promise<string> {
	if (isTauri()) {
		return invoke<string>("encrypt_note", { plaintext, password });
	}
	return encryptWeb(plaintext, password);
}

/** Decrypts current payloads and legacy native/browser payloads. */
export async function decryptNoteContent(payload: string, password: string): Promise<string> {
	if (isTauri()) {
		return invoke<string>("decrypt_note", { payload, password });
	}
	return decryptWeb(payload, password);
}
