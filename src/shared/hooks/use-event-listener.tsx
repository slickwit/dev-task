import { useEffect, useLayoutEffect, useRef } from "react";

// ----------------------------------------------------------------------

type UseEventListenerOptions = boolean | AddEventListenerOptions;

interface ElementRef<T extends EventTarget = HTMLElement> {
	current: T | null;
}

const useIsomorphicLayoutEffect = typeof document !== "undefined"
	? useLayoutEffect
	: useEffect;

export function useEventListener<K extends keyof HTMLElementEventMap>(
	eventName: K,
	handler: (event: HTMLElementEventMap[K]) => void,
	element?: ElementRef,
	options?: UseEventListenerOptions,
) {
	const savedHandler = useRef<typeof handler>(handler);

	useIsomorphicLayoutEffect(() => {
		savedHandler.current = handler;
	}, [handler]);

	const capture = typeof options === "boolean"
		? options
		: options?.capture;
	const passive = typeof options === "object"
		? options?.passive
		: undefined;
	const once = typeof options === "object"
		? options?.once
		: undefined;

	useEffect(() => {
		const targetElement = element?.current ?? document;
		if (!targetElement?.addEventListener) {
			return;
		}

		const listenerOptions: UseEventListenerOptions | undefined
			= typeof options === "boolean"
				? options
				: options
					? { capture, passive, once }
					: undefined;

		const eventListener = (event: Event) => savedHandler.current(event as HTMLElementEventMap[K]);

		targetElement.addEventListener(eventName, eventListener, listenerOptions);

		return () => {
			targetElement.removeEventListener(eventName, eventListener, listenerOptions);
		};
	}, [
		eventName,
		element,
		capture,
		passive,
		once,
	]);
}
