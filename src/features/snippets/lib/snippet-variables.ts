export interface SnippetVariable {
	name: string;
	defaultValue: string;
}

const VARIABLE_PATTERN = /\{\{\s*([a-z_][\w-]*)(?::([^}]*)|\s*)\}\}/gi;

/**
 * Extract unique `{{variable}}` or `{{variable:defaultValue}}` placeholders
 * in order of first appearance.
 */
export function extractSnippetVariables(code: string): SnippetVariable[] {
	const seen = new Map<string, SnippetVariable>();
	for (const match of code.matchAll(VARIABLE_PATTERN)) {
		const name = match[1]?.trim();
		if (!name) {
			continue;
		}
		const defaultValue = (match[2] ?? "").trim();
		const existing = seen.get(name);
		if (!existing) {
			seen.set(name, { name, defaultValue });
		}
		else if (!existing.defaultValue && defaultValue) {
			seen.set(name, { name, defaultValue });
		}
	}
	return [
		...seen.values(),
	];
}

/**
 * Replace all `{{variable}}` / `{{variable:default}}` placeholders using `values`,
 * falling back to each placeholder's default value (or leaving `{{variable}}` if both are empty).
 */
export function interpolateSnippet(
	code: string,
	values: Record<string, string>,
): string {
	return code.replace(VARIABLE_PATTERN, (fullMatch, rawName: string, rawDefault?: string) => {
		const name = rawName.trim();
		const provided = values[name];
		if (typeof provided === "string" && provided.length > 0) {
			return provided;
		}
		const fallback = (rawDefault ?? "").trim();
		if (fallback.length > 0) {
			return fallback;
		}
		return fullMatch;
	});
}

export interface StarterSnippetSeed {
	title: string;
	description: string;
	language: string;
	tags: string[];
	code: string;
}

export const STARTER_SNIPPETS_VERSION = 2;

export const STARTER_SNIPPETS: StarterSnippetSeed[] = [
	{
		title: "OpenSSL: Generate Hex Secret (24 bytes)",
		description: "Generate a cryptographically random 24-byte (48-char) hex string",
		language: "bash",
		tags: ["security", "openssl"],
		code: "openssl rand -hex {{bytes:24}}",
	},
	{
		title: "OpenSSL: Generate Base64 Secret",
		description: "Generate a random Base64 secret key for JWT_SECRET / AUTH_SECRET",
		language: "bash",
		tags: ["security", "openssl"],
		code: "openssl rand -base64 {{bytes:32}}",
	},
	{
		title: "SSH: Remote Server Login",
		description: "Connect to a remote host over SSH with optional custom port",
		language: "bash",
		tags: ["ssh", "ops"],
		code: "ssh -p {{port:22}} {{user:root}}@{{host}}",
	},
	{
		title: "SSH: Local Port Forward (Tunnel)",
		description: "Forward a remote service (e.g. Postgres/Redis) to a local port",
		language: "bash",
		tags: ["ssh", "tunnel"],
		code: "ssh -N -L {{localPort:5432}}:127.0.0.1:{{remotePort:5432}} {{user:root}}@{{host}}",
	},
	{
		title: "SSH: Copy Public Key to Server",
		description: "Install your local SSH public key on a remote server",
		language: "bash",
		tags: ["ssh", "ops"],
		code: "ssh-copy-id -i ~/.ssh/{{keyFile:id_ed25519.pub}} -p {{port:22}} {{user:root}}@{{host}}",
	},
	{
		title: "Git: Feature Branch",
		description: "Create and switch to a ticketed feature branch",
		language: "bash",
		tags: ["git"],
		code: "git checkout -b {{type:feat}}/{{ticket}}-{{slug}}",
	},
	{
		title: "Docker: Interactive Shell",
		description: "Exec into a running container with sh or bash",
		language: "bash",
		tags: ["docker"],
		code: "docker exec -it {{container}} {{shell:/bin/sh}}",
	},
	{
		title: "cURL: Authenticated JSON POST",
		description: "Send a Bearer-authenticated JSON request",
		language: "bash",
		tags: ["api", "curl"],
		code: [
			"curl -X POST \"{{url:http://localhost:3000/api}}\" \\",
			"  -H \"Authorization: Bearer {{token}}\" \\",
			"  -H \"Content-Type: application/json\" \\",
			"  -d '{\"{{key:id}}\": \"{{value:123}}\"}'",
		].join("\n"),
	},
	{
		title: "SQL: Safe Rollback Transaction",
		description: "Test mutating SQL safely inside a transaction before committing",
		language: "sql",
		tags: ["sql", "db"],
		code: [
			"BEGIN;",
			"",
			"{{query:SELECT * FROM users WHERE id = 1;}}",
			"",
			"ROLLBACK; -- Switch to COMMIT once verified",
		].join("\n"),
	},
];
