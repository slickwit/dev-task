// Synchronously apply saved theme mode & preset before CSS/React paints (prevents white flash)
(function () {
	try {
		const mode = localStorage.getItem("theme") || "system";
		const preset = localStorage.getItem("themeColorPreset") || "default";
		const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
		const isDark = mode === "dark" || (mode === "system" && prefersDark);
		const root = document.documentElement;
		root.classList.toggle("dark", isDark);
		root.style.colorScheme = isDark ? "dark" : "light";
		root.setAttribute("data-theme", preset);
	}
	catch {
		// Ignore storage errors
	}
})();
