import { beforeEach, describe, expect, it } from "vitest";

import { buildTodoDocument, extractTextFromNode, hasPendingTodoConflict, normalizeStoredTodos, useTodoStore } from "@/features/todos/store/todo.store";

describe("todo store helpers", () => {
	it("only treats incoming changes as conflicts when local edits are unsaved", () => {
		const synced = [
			{ todo: "Original", completed: false },
		];
		const locallyEdited = [
			{ todo: "Local edit", completed: false },
		];

		expect(hasPendingTodoConflict(synced, synced, null)).toBe(false);
		expect(hasPendingTodoConflict(
			locallyEdited,
			synced,
			null,
		)).toBe(true);
	});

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

	it("clearCompleted removes checked todos and increments externalRevision", async () => {
		useTodoStore.setState({
			todos: [
				{ todo: "Done task", completed: true },
				{ todo: "Open task", completed: false },
				{ todo: "Another done", completed: true },
			],
			externalRevision: 0,
		});

		const removed = await useTodoStore.getState().clearCompleted();

		expect(removed).toBe(2);
		expect(useTodoStore.getState().todos).toEqual([
			{ todo: "Open task", completed: false },
		]);
		expect(useTodoStore.getState().externalRevision).toBe(1);
	});

	it("clearCompleted is a no-op when no todos are completed", async () => {
		useTodoStore.setState({
			todos: [
				{ todo: "Still open", completed: false },
			],
			externalRevision: 2,
		});

		const removed = await useTodoStore.getState().clearCompleted();

		expect(removed).toBe(0);
		expect(useTodoStore.getState().externalRevision).toBe(2);
	});
});
