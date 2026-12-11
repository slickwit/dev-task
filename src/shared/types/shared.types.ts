import type * as SheetPrimitive from "@radix-ui/react-dialog";
import type * as React from "react";

export interface LayoutProps {
	children?: React.ReactNode;
}

export interface ErrorBoundaryProps {
	children: React.ReactNode;
}

export interface ErrorBoundaryState {
	hasError: boolean;
	message: string;
}

export interface ISidebarContext {
	state: "expanded" | "collapsed";
	open: boolean;
	setOpen: (open: boolean) => void;
	openMobile: boolean;
	setOpenMobile: (open: boolean) => void;
	isMobile: boolean;
	toggleSidebar: () => void;
	sidebarWidth: number;
	setSidebarWidth: (width: number) => void;
}

export interface SheetContentProps extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content> {
	side?: "top" | "right" | "bottom" | "left";
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
	size?: "default" | "sm" | "lg" | "icon";
	asChild?: boolean;
}

export interface DebouncedAsyncFn<T extends (...args: any[]) => Promise<any>> {
	(...args: Parameters<T>): void;
	flush: () => Promise<void>;
	cancel: () => void;
}

export type UseEventListenerOptions = boolean | AddEventListenerOptions;

export interface ElementRef<T extends EventTarget = HTMLElement> {
	current: T | null;
}

export type BooleanInit = boolean | (() => boolean);

export interface ExportImportFeedback {
	ok: boolean;
	message: string;
	cancelled?: boolean;
}
