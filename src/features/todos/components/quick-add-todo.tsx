import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useEffect } from "react";
import { Controller, FormProvider, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";

import { useTodoStore } from "@/features/todos/store/todo.store";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";

// ----------------------------------------------------------------------

interface QuickAddTodoProps {
	open: boolean;
	onClose: () => void;
}

const todoSchema = z.object({
	todos: z.array(z.object({
		todo: z.string().trim().min(1, "Item name is required"),
		completed: z.boolean(),
	})).min(1, "Please add a todo item."),
});

export default function QuickAddTodo({ open = false, onClose }: QuickAddTodoProps) {
	const addMultipleTodo = useTodoStore(state => state.addMultiple);
	const methods = useForm<z.infer<typeof todoSchema>>({
		defaultValues: {
			todos: [
				{ todo: "", completed: false },
			],
		},
		resolver: zodResolver(todoSchema),
	});
	const { fields, append, remove, replace } = useFieldArray({ control: methods.control, name: "todos" });

	useEffect(() => {
		if (!open) {
			methods.reset({
				todos: [
					{ todo: "", completed: false },
				],
			});
		}
	}, [open, methods]);

	const onSubmit = async (data: z.infer<typeof todoSchema>) => {
		await addMultipleTodo(data.todos);
		methods.reset({
			todos: [
				{ todo: "", completed: false },
			],
		});
		onClose();
	};

	const errors = methods.formState.errors.todos;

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
					<DialogTitle>Quick Add Todo Item</DialogTitle>
				</DialogHeader>
				<FormProvider {...methods}>
					<form onSubmit={methods.handleSubmit(onSubmit)}>
						<div className="mb-4 flex flex-col gap-y-2">
							{fields.map((field, i) => (
								<div key={field.id} className="flex items-center gap-x-2">
									<Controller
										control={methods.control}
										name={`todos.${i}.completed`}
										render={({ field: checkboxField }) => (
											<Checkbox
												title="Completed"
												checked={checkboxField.value}
												onCheckedChange={value => checkboxField.onChange(value === true)}
											/>
										)}
									/>
									<div className="w-full">
										<Input
											id={`todos.${i}.todo`}
											{...methods.register(`todos.${i}.todo`)}
											placeholder="Todo Item"
											autoFocus={i === fields.length - 1}
											autoComplete="off"
											autoCorrect="off"
											spellCheck={false}
											className={cn(!!errors?.[i]?.todo?.message && "border-red-600 text-red-600")}
										/>
										{!!errors?.[i]?.todo?.message && (
											<p className="ml-1.5 text-sm text-red-600">{errors[i]?.todo?.message}</p>
										)}
									</div>
									<div className="flex flex-shrink-0">
										<Button
											type="button"
											size="icon"
											variant="ghost"
											disabled={fields.length <= 1}
											aria-label="Remove todo item"
											onClick={() => {
												remove(i);
											}}
										>
											<X />
										</Button>
									</div>
								</div>
							))}
							{errors?.root?.message && (
								<p className="ml-1.5 text-sm text-red-600">{errors.root.message}</p>
							)}
							<div className="mt-6 flex w-full gap-x-2">
								<Button
									type="button"
									className="w-full"
									onClick={() => {
										append({
											todo: "",
											completed: false,
										});
									}}
								>
									Add More
								</Button>
								<Button
									type="button"
									className="w-full"
									onClick={() => {
										replace([
											{
												todo: "",
												completed: false,
											},
										]);
									}}
									disabled={fields.length <= 1}
								>
									Clear
								</Button>
							</div>
						</div>
						<DialogFooter>
							<Button type="submit">Save</Button>
						</DialogFooter>
					</form>
				</FormProvider>
			</DialogContent>
		</Dialog>
	);
}
