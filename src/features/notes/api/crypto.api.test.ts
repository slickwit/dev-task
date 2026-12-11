import { describe, expect, it } from "vitest";

import { decryptNoteContent, encryptNoteContent } from "@/features/notes/api/crypto.api";

describe("note encryption helper (Web Crypto fallback)", () => {
	it("round-trips HTML and unicode secrets", async () => {
		const secret = "<p>DATABASE_URL=postgres://user:pass@localhost/db 🔐</p>";
		const encrypted = await encryptNoteContent(secret, "my-strong-pass");

		expect(encrypted).toMatch(/^devtask-enc:v2:/);
		expect(encrypted).not.toContain("DATABASE_URL");
		const decrypted = await decryptNoteContent(encrypted, "my-strong-pass");
		expect(decrypted).toBe(secret);
	});

	it("decrypts the shared native/browser Argon2id format", async () => {
		const nativePayload = "devtask-enc:v2:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:P2vvuVXoLtwV9Ze4Oje+40uLHBjnGsTYKlx87nCk7XM361fCq3i0vgw=";

		await expect(
			decryptNoteContent(nativePayload, "fixture-password"),
		).resolves.toBe("<p>shared format 🔐</p>");
	});

	it("continues to decrypt legacy native payloads", async () => {
		const legacyNativePayload = "devtask-enc:v1:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:P2vvuVXoLtwV9Ze4Oje+40uLHBjnGsTYKlx87nCk7XM361fCq3i0vgw=";

		await expect(
			decryptNoteContent(legacyNativePayload, "fixture-password"),
		).resolves.toBe("<p>shared format 🔐</p>");
	});

	it("continues to decrypt legacy browser payloads", async () => {
		const legacyPayload = "devtask-enc-web:v1:AAECAwQFBgcICQoLDA0ODw==:EBESExQVFhcYGRob:YFJDSHNH45BSg954/LskbbxwoSVtTubyMcJYq60yvPa0nOIWPeRS6jY=";

		await expect(
			decryptNoteContent(legacyPayload, "fixture-password"),
		).resolves.toBe("<p>shared format 🔐</p>");
	});

	it("rejects wrong passwords cleanly", async () => {
		const encrypted = await encryptNoteContent("<p>Secret</p>", "right-pass");
		await expect(decryptNoteContent(encrypted, "wrong-pass")).rejects.toThrow("Incorrect password");
	});
});
