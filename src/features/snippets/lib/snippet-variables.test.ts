import { describe, expect, it } from "vitest";

import {
	extractSnippetVariables,
	interpolateSnippet,
} from "@/features/snippets/lib/snippet-variables";
import { useSnippetStore } from "@/features/snippets/store/snippet.store";

describe("snippet-variables", () => {
	it("extracts unique variables in appearance order with optional defaults", () => {
		const code = "git checkout -b {{type:feat}}/{{ticket}}-{{slug}} && echo {{ticket:PROJ-1}}";
		expect(extractSnippetVariables(code)).toEqual([
			{ name: "type", defaultValue: "feat" },
			{ name: "ticket", defaultValue: "PROJ-1" },
			{ name: "slug", defaultValue: "" },
		]);
	});

	it("interpolates provided values and falls back to default values or raw placeholders", () => {
		const code = "docker exec -it {{container}} {{shell:/bin/sh}} {{extra}}";
		expect(
			interpolateSnippet(code, { container: "api-1", shell: "", extra: "" }),
		).toBe("docker exec -it api-1 /bin/sh {{extra}}");

		expect(
			interpolateSnippet(code, { container: "db-1", shell: "/bin/bash", extra: "-l" }),
		).toBe("docker exec -it db-1 /bin/bash -l");
	});
});

describe("useSnippetStore", () => {
	it("creates, updates, pins, records usage, and deletes snippets cleanly", async () => {
		useSnippetStore.setState({ snippets: [], selectedSnippetId: null });

		const created = await useSnippetStore.getState().addSnippet({
			title: "Test SSH",
			description: "Quick SSH login",
			language: "bash",
			tags: ["SSH", "#ops"],
			code: "ssh {{user:root}}@{{host}}",
		});

		expect(created.tags).toEqual(["ssh", "ops"]);
		expect(useSnippetStore.getState().snippets).toHaveLength(1);

		await useSnippetStore.getState().togglePinSnippet(created.id);
		expect(useSnippetStore.getState().snippets[0].pinned).toBe(true);

		await useSnippetStore.getState().recordSnippetUse(created.id);
		expect(useSnippetStore.getState().snippets[0].usageCount).toBe(1);

		await useSnippetStore.getState().updateSnippet(created.id, { title: "Prod SSH" });
		expect(useSnippetStore.getState().snippets[0].title).toBe("Prod SSH");

		await useSnippetStore.getState().deleteSnippet(created.id);
		expect(useSnippetStore.getState().snippets).toHaveLength(0);
	});
});
