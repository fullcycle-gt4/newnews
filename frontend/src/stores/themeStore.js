import { create } from 'zustand';

/**
 * Global theme store (Zustand).
 * Manages the in-memory dark/light theme and syncs Bootstrap's theme attribute.
 */
export const useThemeStore = create((set) => {
	const getInitialTheme = () => {
		try {
			return (
				window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
			);
		} catch {
			return false;
		}
	};

	const initialTheme = getInitialTheme();

	// Apply the initial theme to the document root immediately
	document.documentElement.setAttribute(
		'data-bs-theme',
		initialTheme ? 'dark' : 'light',
	);

	return {
		// Current dark mode state
		isDarkMode: initialTheme,

		setTheme: (theme) =>
			set(() => {
				const isDarkMode = theme === 'dark';
				document.documentElement.setAttribute(
					'data-bs-theme',
					isDarkMode ? 'dark' : 'light',
				);
				return { isDarkMode };
			}),

		toggleDarkMode: () =>
			set((state) => {
				const newTheme = !state.isDarkMode;
				document.documentElement.setAttribute(
					'data-bs-theme',
					newTheme ? 'dark' : 'light',
				);
				return { isDarkMode: newTheme };
			}),
	};
});
