import * as React from "react";

import { Button } from "@/components/ui/button";

interface ErrorBoundaryState {
	hasError: boolean;
	message: string;
}

export class ErrorBoundary extends React.Component<
	{ children: React.ReactNode },
	ErrorBoundaryState
> {
	constructor(props: { children: React.ReactNode }) {
		super(props);
		this.state = { hasError: false, message: "" };
	}

	static getDerivedStateFromError(error: Error): ErrorBoundaryState {
		return {
			hasError: true,
			message: error?.message || "An unexpected error occurred.",
		};
	}

	componentDidCatch(error: Error, info: React.ErrorInfo) {
		console.error("Unhandled application error:", error, info);
	}

	render() {
		if (this.state.hasError) {
			return (
				<div className="flex h-svh w-full flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground">
					<h1 className="text-lg font-semibold">Something went wrong</h1>
					<p className="max-w-md text-sm text-muted-foreground">
						{this.state.message}
					</p>
					<Button
						type="button"
						onClick={() => window.location.reload()}
					>
						Reload App
					</Button>
				</div>
			);
		}

		return this.props.children;
	}
}
