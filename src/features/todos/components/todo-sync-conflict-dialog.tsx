import { useEffect, useState } from "react";

import { useTodoStore } from "@/features/todos/store/todo.store";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";

export default function TodoSyncConflictDialog() {
	const conflict = useTodoStore(state => state.syncConflict);
	const loadConflictingTodos = useTodoStore(state => state.loadConflictingTodos);
	const keepLocalTodos = useTodoStore(state => state.keepLocalTodos);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [dismissed, setDismissed] = useState(false);

	useEffect(() => {
		setDismissed(false);
	}, [conflict]);

	async function handleKeepLocal() {
		setSaving(true);
		setError(null);
		try {
			await keepLocalTodos();
		}
		catch (cause) {
			console.error("Failed to save local todo changes:", cause);
			setError("Could not save your todos. Your local list is still available; try again.");
		}
		finally {
			setSaving(false);
		}
	}

	return (
		<Dialog
			open={conflict !== null && !dismissed}
			onOpenChange={(open) => {
				if (!open) {
					setDismissed(true);
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Todo list changed in another window</DialogTitle>
					<DialogDescription>
						Another window saved a different todo list. Choose which version to keep. Loading the other list replaces the list currently shown in this window.
					</DialogDescription>
				</DialogHeader>
				{error && <p className="text-sm text-destructive" role="alert">{error}</p>}
				<DialogFooter>
					<Button type="button" variant="outline" disabled={saving} onClick={loadConflictingTodos}>
						Load other window’s list
					</Button>
					<Button type="button" disabled={saving} onClick={() => void handleKeepLocal()}>
						{saving ? "Saving…" : "Keep this window’s list"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
