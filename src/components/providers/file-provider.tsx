import * as React from "react";

import CommandPalette from "@/components/dialogs/command-palette";
import QuickAddTodo from "@/components/dialogs/quick-add-todo";
import { useBoolean } from "@/hooks/use-boolean";
import { useEventListener } from "@/hooks/use-event-listener";
import { useFileStore } from "@/store/file.store";

// ----------------------------------------------------------------------

interface IFileContext {
	editorDetailOpen: boolean;
	editorDetailToggle: () => void;
	openQuickAddTodo: () => void;
	openCommandPalette: () => void;
}

const FileContext = React.createContext<IFileContext | null>(null);

function useFileContext() {
	const context = React.useContext(FileContext);
	if (!context) {
		throw new Error("useFileContext must be used within a FileProvider.");
	}
	return context;
}

function isEditableInputTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	const tagName = target.tagName;
	if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
		return true;
	}
	return Boolean(target.closest("[role='dialog']"));
}

function FileProvider({ children }: { children?: React.ReactNode }) {
	const showMenu = useBoolean(false);
	const quickAddTodoDialog = useBoolean(false);
	const commandPaletteDialog = useBoolean(false);
	const hydrated = useFileStore(state => state._hasHydrated);
	const activeTabId = useFileStore(state => state.activeTabId);
	const addFile = useFileStore(state => state.addFile);
	const closeTab = useFileStore(state => state.closeTab);
	const saveFile = useFileStore(state => state.saveFile);
	const saveAll = useFileStore(state => state.saveAll);
	const setTab = useFileStore(state => state.setTab);

	useEventListener("keydown", (e: KeyboardEvent) => {
		if (!(e.metaKey || e.ctrlKey)) {
			return;
		}

		// Allow Ctrl+K / Ctrl+P to toggle Command Palette even from inside the editor
		if (!e.shiftKey && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "p")) {
			e.preventDefault();
			commandPaletteDialog.onToggle();
			return;
		}

		if (isEditableInputTarget(e.target)) {
			return;
		}

		if (!e.shiftKey) {
			switch (e.key.toLowerCase()) {
				case "n":
				case "t":
					e.preventDefault();
					void addFile();
					break;
				case "w":
					e.preventDefault();
					void closeTab();
					break;
				case "s":
					e.preventDefault();
					void saveFile(activeTabId ?? undefined);
					break;
				case "1":
				case "2":
				case "3":
				case "4":
				case "5":
				case "6":
				case "7":
				case "8":
				case "9":
					e.preventDefault();
					void setTab(Number(e.key) - 1);
					break;
				default:
					break;
			}
		}
		else {
			switch (e.key.toLowerCase()) {
				case "s":
					e.preventDefault();
					void saveAll();
					break;
				default:
					break;
			}
		}
	});

	const contextValue = React.useMemo<IFileContext>(() => ({
		editorDetailOpen: showMenu.value,
		editorDetailToggle: showMenu.onToggle,
		openQuickAddTodo: quickAddTodoDialog.onTrue,
		openCommandPalette: commandPaletteDialog.onTrue,
	}), [
		showMenu.value,
		showMenu.onToggle,
		quickAddTodoDialog.onTrue,
		commandPaletteDialog.onTrue,
	]);

	if (!hydrated) {
		return null;
	}

	return (
		<FileContext.Provider value={contextValue}>
			{children}
			<QuickAddTodo open={quickAddTodoDialog.value} onClose={quickAddTodoDialog.onFalse} />
			<CommandPalette
				open={commandPaletteDialog.value}
				onClose={commandPaletteDialog.onFalse}
				onOpenQuickAddTodo={quickAddTodoDialog.onTrue}
				onToggleToolbar={showMenu.onToggle}
			/>
		</FileContext.Provider>
	);
}

export { FileProvider, useFileContext };
