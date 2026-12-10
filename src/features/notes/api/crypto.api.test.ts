import { describe, expect, it } from "vitest";

import { decryptNoteContent, encryptNoteContent } from "@/features/notes/api/crypto.api";

describe("note encryption helper (Web Crypto fallback)", () => {
	it("round-trips HTML and unicode secrets", async () => {
		const secret = "<p>DATABASE_URL=postgres://user:pass@localhost/db 🔐</p>";
		const encrypted = await encryptNoteContent(secret, "my-strong-pass");

		expect(encrypted).not.toContain("DATABASE_URL");
		const decrypted = await decryptNoteContent(encrypted, "my-strong-pass");
		expect(decrypted).toBe(secret);
	});

	it("rejects wrong passwords cleanly", async () => {
		const encrypted = await encryptNoteContent("<p>Secret</p>", "right-pass");
		await expect(decryptNoteContent(encrypted, "wrong-pass")).rejects.toThrow("Incorrect password");
	});
});
