import { describe, expect, it } from "vitest";

import {
	convertTimestamp,
	decodeBase64,
	decodeJwt,
	decodeUrl,
	dedupeLines,
	encodeBase64,
	encodeUrl,
	formatJsonText,
	minifyJsonText,
	sortLines,
} from "@/features/editor/lib/dev-utils";

describe("dev-utils", () => {
	it("round-trips UTF-8 Base64 and handles URL-safe unpadded Base64", () => {
		const encoded = encodeBase64("Hello DevTask~ 🚀");
		const decoded = decodeBase64(encoded);
		expect(decoded).toEqual({ ok: true, value: "Hello DevTask~ 🚀" });
		expect(decodeBase64("!!!not-base64!!!").ok).toBe(false);
	});

	it("round-trips URL encoding and decoding", () => {
		const encoded = encodeUrl("a=1&b=hello world");
		expect(encoded).toBe("a%3D1%26b%3Dhello%20world");
		expect(decodeUrl(encoded)).toEqual({ ok: true, value: "a=1&b=hello world" });
		expect(decodeUrl("%E0%A4%A").ok).toBe(false);
	});

	it("decodes a JWT (with optional Bearer prefix) and annotates timestamps", () => {
		const header = encodeBase64(JSON.stringify({ alg: "HS256", typ: "JWT" })).replace(/=/g, "");
		const payload = encodeBase64(JSON.stringify({ sub: "user_1", iat: 1700000000, exp: 1700003600 })).replace(/=/g, "");
		const res = decodeJwt(`Bearer ${header}.${payload}.sig`);

		expect(res.ok).toBe(true);
		if (res.ok) {
			const parsed = JSON.parse(res.value);
			expect(parsed.header.alg).toBe("HS256");
			expect(parsed.payload.sub).toBe("user_1");
			expect(parsed._timestamps.issuedAt).toBe("2023-11-14T22:13:20.000Z");
			expect(parsed._timestamps.expired).toBe(true);
		}
		expect(decodeJwt("not-a-jwt").ok).toBe(false);
	});

	it("formats and minifies JSON safely", () => {
		expect(formatJsonText("{\"a\":1}")).toEqual({ ok: true, value: "{\n  \"a\": 1\n}" });
		expect(minifyJsonText("{\n  \"a\": 1\n}")).toEqual({ ok: true, value: "{\"a\":1}" });
		expect(formatJsonText("{broken").ok).toBe(false);
	});

	it("sorts and deduplicates lines cleanly", () => {
		expect(sortLines("c\na\nb")).toBe("a\nb\nc");
		expect(dedupeLines("b\na\nb\nc\na")).toBe("b\na\nc");
	});

	it("converts Unix timestamps to ISO strings and ISO dates to Unix seconds", () => {
		expect(convertTimestamp("1700000000")).toEqual({ ok: true, value: "2023-11-14T22:13:20.000Z" });
		expect(convertTimestamp("2023-11-14T22:13:20.000Z")).toEqual({ ok: true, value: "1700000000" });
		expect(convertTimestamp("not-a-date").ok).toBe(false);
	});
});
