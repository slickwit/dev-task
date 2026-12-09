import { beforeEach, describe, expect, it } from "vitest";

import { buildTodoDocument, extractTextFromNode, normalizeStoredTodos, useTodoStore } from "@/store/todo.store";

describe("todo store helpers", () => {
	it("recovers legacy { completed, content } entries created by the old quickAdd bug", () => {
		const result = normalizeStoredTodos([
			{ todo: "Valid task", completed: false },
			{ content: "Legacy quickAdd task", completed: true },
			{ invalid: 123 },
		]);

		expect(result).toEqual({
			migrated: true,
			todos: [
				{ todo: "Valid task", completed: false },
				{ todo: "Legacy quickAdd task", completed: true },
			],
		});
	});

	it("builds safe ProseMirror JSON without HTML interpretation for angle brackets", () => {
		const doc = buildTodoDocument([
			{ todo: "Fix <Button /> when a < b", completed: true },
		]);

		expect(doc).toEqual({
			type: "doc",
			content: [
				{
					type: "taskList",
					content: [
						{
							type: "taskItem",
							attrs: { checked: true },
							content: [
								{ type: "text", text: "Fix <Button /> when a < b" },
							],
						},
					],
				},
			],
		});
	});

	it("concatenates all inline text children in a taskItem", () => {
		const text = extractTextFromNode({
			type: "taskItem",
			content: [
				{ type: "text", text: "Hello " },
				{ type: "text", text: "world" },
			],
		});
		expect(text).toBe("Hello world");
	});
});

describe("useTodoStore actions", () => {
	beforeEach(() => {
		useTodoStore.setState({
			todos: [],
			externalRevision: 0,
			_hasHydrated: true,
		});
	});

	it("quickAdd stores items with the { todo, completed } shape", async () => {
		await useTodoStore.getState().quickAdd("Write tests", false);
		expect(useTodoStore.getState().todos).toEqual([
			{ todo: "Write tests", completed: false },
		]);
	});
});
