export interface DebouncedAsyncFn<T extends (...args: any[]) => Promise<any>> {
	(...args: Parameters<T>): void;
	flush: () => Promise<void>;
	cancel: () => void;
}

export function debounce<T extends (...args: any[]) => void>(
	fn: T,
	delay: number = 250,
): (...args: Parameters<T>) => void {
	let timerId: ReturnType<typeof setTimeout> | null = null;

	return (...args: Parameters<T>) => {
		if (timerId !== null) {
			clearTimeout(timerId);
		}

		timerId = setTimeout(() => {
			timerId = null;
			fn(...args);
		}, delay);
	};
}

export function debounceAsync<T extends (...args: any[]) => Promise<any>>(
	fn: T,
	delay: number = 250,
): DebouncedAsyncFn<T> {
	let timerId: ReturnType<typeof setTimeout> | null = null;
	let isPending = false;
	let queuedArgs: Parameters<T> | null = null;
	let activePromise: Promise<void> | null = null;

	const run = async (args: Parameters<T>) => {
		isPending = true;
		let currentArgs: Parameters<T> | null = args;

		try {
			while (currentArgs !== null) {
				const nextArgs = currentArgs;
				currentArgs = null;
				await fn(...nextArgs);
				if (queuedArgs !== null) {
					currentArgs = queuedArgs;
					queuedArgs = null;
				}
			}
		}
		finally {
			isPending = false;
			activePromise = null;
		}
	};

	const invoke = (args: Parameters<T>) => {
		if (isPending) {
			queuedArgs = args;
			return;
		}
		activePromise = run(args);
	};

	const debounced = ((...args: Parameters<T>) => {
		queuedArgs = args;
		if (timerId !== null) {
			clearTimeout(timerId);
		}

		timerId = setTimeout(() => {
			timerId = null;
			if (queuedArgs !== null) {
				const nextArgs = queuedArgs;
				queuedArgs = null;
				invoke(nextArgs);
			}
		}, delay);
	}) as DebouncedAsyncFn<T>;

	debounced.flush = async () => {
		if (timerId !== null) {
			clearTimeout(timerId);
			timerId = null;
		}

		if (queuedArgs !== null) {
			const nextArgs = queuedArgs;
			queuedArgs = null;
			if (isPending) {
				queuedArgs = nextArgs;
			}
			else {
				activePromise = run(nextArgs);
			}
		}

		if (activePromise) {
			await activePromise;
		}
	};

	debounced.cancel = () => {
		if (timerId !== null) {
			clearTimeout(timerId);
			timerId = null;
		}
		queuedArgs = null;
	};

	return debounced;
}
