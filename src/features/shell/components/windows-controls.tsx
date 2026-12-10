import { useCallback, useEffect, useState } from "react";

import { useSettingStore } from "@/features/settings/store/setting.store";
import { getAppWindow } from "@/shared/lib/tauri";
import { Button } from "@/shared/ui/button";

// ----------------------------------------------------------------------

export default function WindowsControls() {
	const [isMaximized, setIsMaximized] = useState(false);
	const closeToTray = useSettingStore(state => state.closeToTray);

	const syncMaximized = useCallback(async () => {
		const win = getAppWindow();
		if (!win) {
			return;
		}
		const max = await win.isMaximized();
		setIsMaximized(max);
	}, []);

	useEffect(() => {
		void syncMaximized();

		const win = getAppWindow();
		if (!win) {
			return;
		}

		let unlisten: (() => void) | undefined;
		void win.onResized(() => {
			void syncMaximized();
		}).then((fn) => {
			unlisten = fn;
		});

		return () => {
			unlisten?.();
		};
	}, [syncMaximized]);

	const handleCloseClick = async () => {
		await getAppWindow()?.close();
	};

	const handleMinimizeClick = async () => {
		await getAppWindow()?.minimize();
	};

	const handleToggleMaximize = async () => {
		const win = getAppWindow();
		if (!win) {
			return;
		}
		await win.toggleMaximize();
		await syncMaximized();
	};

	return (
		<div className="flex h-full items-center">
			<Button
				type="button"
				onClick={() => void handleMinimizeClick()}
				variant="ghost"
				className="h-full w-10 rounded-none p-0 text-muted-foreground hover:bg-accent/70 hover:text-foreground"
				title="Minimize"
				aria-label="Minimize window"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 14 14"
					width="14"
					height="14"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.1"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					<rect x="3" y="6.5" width="8" height="0.8" />
				</svg>
			</Button>

			<Button
				type="button"
				onClick={() => void handleToggleMaximize()}
				variant="ghost"
				className="h-full w-10 rounded-none p-0 text-muted-foreground hover:bg-accent/70 hover:text-foreground"
				title={isMaximized ? "Restore" : "Maximize"}
				aria-label={isMaximized ? "Restore window" : "Maximize window"}
			>
				{isMaximized
					? (
							<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 512.000000 512.000000" preserveAspectRatio="xMidYMid meet" className="fill-current">
								<g transform="translate(0.000000,512.000000) scale(0.100000,-0.100000)">
									<path d="M1781 5105 c-178 -39 -348 -172 -429 -336 -76 -153 -72 -66 -72 -1569 0 -1503 -4 -1416 72 -1569 82 -166 251 -297 434 -336 104 -22 2724 -22 2828 0 239 50 441 252 491 491 22 104 22 2724 0 2828 -50 239 -252 441 -491 491 -100 21 -2735 21 -2833 0z m2830 -336 c71 -33 125 -87 158 -158 l26 -56 0 -1355 0 -1355 -26 -56 c-33 -71 -87 -125 -158 -158 l-56 -26 -1355 0 -1355 0 -56 26 c-71 33 -125 87 -158 158 l-26 56 -3 1334 c-3 1466 -6 1387 58 1482 36 55 91 96 163 120 49 18 123 18 1392 16 l1340 -2 56 -26z" />
									<path d="M501 3825 c-178 -39 -348 -172 -429 -336 -76 -153 -72 -66 -72 -1569 0 -1503 -4 -1416 72 -1569 82 -166 251 -297 434 -336 104 -22 2724 -22 2828 0 183 39 352 170 434 336 60 121 72 188 72 417 l0 192 -159 0 -159 0 -4 -197 c-3 -189 -4 -200 -29 -254 -33 -71 -87 -125 -158 -158 l-56 -26 -1355 0 -1355 0 -56 26 c-71 33 -125 87 -158 158 l-26 56 0 1355 0 1355 26 56 c33 71 87 125 158 158 54 25 65 26 254 29 l197 4 0 159 0 159 -197 -1 c-129 0 -220 -5 -262 -14z" />
								</g>
							</svg>
						)
					: (
							<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 20 20">
								<path fill="currentColor" d="M4 5.5A1.5 1.5 0 0 1 5.5 4h9A1.5 1.5 0 0 1 16 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 14.5zm1.5-.3a.3.3 0 0 0-.3.3v9a.3.3 0 0 0 .3.3h9a.3.3 0 0 0 .3-.3v-9a.3.3 0 0 0-.3-.3z" />
							</svg>
						)}
			</Button>

			<Button
				type="button"
				variant="ghost"
				className="h-full w-10 rounded-none p-0 text-muted-foreground hover:bg-destructive hover:text-destructive-foreground"
				onClick={() => void handleCloseClick()}
				title={closeToTray ? "Hide to system tray" : "Close"}
				aria-label={closeToTray ? "Hide window to system tray" : "Close window"}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 16 16"
					width="14"
					height="14"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.4"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					<line x1="12" y1="4" x2="4" y2="12" />
					<line x1="4" y1="4" x2="12" y2="12" />
				</svg>
			</Button>
		</div>
	);
}
