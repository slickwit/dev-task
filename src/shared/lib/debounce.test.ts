import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { debounceAsync } from "@/shared/lib/debounce";

describe("debounceAsync", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("debounces rapid calls and invokes once with the latest arguments", async () => {
		const spy = vi.fn(async (_val: string) => {});
		const debounced = debounceAsync(spy, 100);

		debounced("a");
		debounced("b");
		debounced("c");

		expect(spy).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(100);

		expect(spy).toHaveBeenCalledTimes(1);
		expect(spy).toHaveBeenLastCalledWith("c");
	});

	it("queues and executes newer arguments arriving while a previous call is still in flight", async () => {
		let resolveFirst!: () => void;
		const calls: string[] = [];

		const fn = vi.fn((value: string) => {
			calls.push(value);
			if (calls.length === 1) {
				return new Promise<void>((resolve) => {
					resolveFirst = resolve;
				});
			}
			return Promise.resolve();
		});

		const debounced = debounceAsync(fn, 50);

		debounced("first");
		await vi.advanceTimersByTimeAsync(50);
		expect(calls).toEqual(["first"]);

		// Second call arrives and timer fires while "first" is still pending
		debounced("second");
		await vi.advanceTimersByTimeAsync(50);
		expect(calls).toEqual(["first"]);

		// Once first resolves, queued "second" must execute rather than be dropped
		resolveFirst();
		await Promise.resolve();
		await Promise.resolve();

		expect(calls).toEqual(["first", "second"]);
	});

	it("flush immediately runs pending debounced work and awaits completion", async () => {
		const calls: string[] = [];
		const debounced = debounceAsync(async (val: string) => {
			calls.push(val);
		}, 500);

		debounced("unsaved");
		expect(calls).toEqual([]);

		await debounced.flush();
		expect(calls).toEqual(["unsaved"]);
	});

	it("cancel drops scheduled work", async () => {
		const spy = vi.fn(async (_val: string) => {});
		const debounced = debounceAsync(spy, 100);

		debounced("cancelled");
		debounced.cancel();

		await vi.advanceTimersByTimeAsync(200);
		expect(spy).not.toHaveBeenCalled();
	});
});
