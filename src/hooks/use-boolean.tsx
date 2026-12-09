import { useCallback, useState } from "react";

// ----------------------------------------------------------------------

type BooleanInit = boolean | (() => boolean);

export function useBoolean(defaultValue: BooleanInit = false) {
	const [value, setValue] = useState<boolean>(() =>
		typeof defaultValue === "function"
			? defaultValue()
			: Boolean(defaultValue),
	);

	const onTrue = useCallback(() => {
		setValue(true);
	}, []);

	const onFalse = useCallback(() => {
		setValue(false);
	}, []);

	const onToggle = useCallback(() => {
		setValue(prev => !prev);
	}, []);

	return {
		value,
		onTrue,
		onFalse,
		onToggle,
		setValue,
	};
}
