import type { FormEvent } from "react";

import { useEffect, useState } from "react";

import { MAX_FILE_NAME_LENGTH } from "@/features/notes/lib/file-display";
import { useFileStore } from "@/features/notes/store/file.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

interface NewUpdateFileProps {
	open: boolean;
	onClose: () => void;
	id?: string;
	name?: string | null;
}

export default function NewUpdateFile({ open = false, onClose, id, name }: NewUpdateFileProps) {
	const addFile = useFileStore(state => state.addFile);
	const updateFileName = useFileStore(state => state.updateFileName);
	const [error, setError] = useState<string | null>(null);
	const [fileName, setFileName] = useState(() => name ?? "");

	useEffect(() => {
		if (open) {
			setFileName(name ?? "");
			setError(null);
		}
	}, [open, id, name]);

	const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const trimmed = fileName.trim();
		if (trimmed === "") {
			setError("File name is required.");
			return;
		}

		if (!id) {
			const success = await addFile(trimmed);
			if (success) {
				setFileName("");
				setError(null);
				onClose();
				return;
			}
			setError("File name already exists.");
			return;
		}

		const success = await updateFileName(trimmed, id);
		if (success) {
			setFileName("");
			setError(null);
			onClose();
			return;
		}
		setError("File name already exists.");
	};

	return (
		<Dialog
			open={open}
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					onClose();
				}
			}}
		>
			<DialogContent className="sm:max-w-[500px]">
				<DialogHeader>
					<DialogTitle>{id ? "Rename File" : "New File"}</DialogTitle>
				</DialogHeader>
				<form onSubmit={handleSubmit}>
					<div className="mb-4">
						<Input
							id="fileName"
							value={fileName}
							placeholder="File name"
							maxLength={MAX_FILE_NAME_LENGTH}
							onChange={(e) => {
								setFileName(e.currentTarget.value);
								setError(null);
							}}
							autoFocus
							autoComplete="off"
							autoCorrect="off"
							className={cn(error && "border-red-600 text-red-600")}
						/>
						{error && <p className="mt-1 ml-1.5 text-sm text-red-600">{error}</p>}
					</div>
					<DialogFooter>
						<Button type="submit">{id ? "Update" : "Create"}</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
