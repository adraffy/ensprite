// Light / dark theme. Until you pick one it follows the system; a pick is remembered in localStorage.
// index.html applies the stored theme before first paint (no flash).
// The <html> "dark" class is the state, so everything agrees.

export const THEME_STORAGE_KEY = 'ensprite.theme';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

/** the remembered choice, if any */
function stored(): 'light' | 'dark' | undefined {
	try {
		const v = localStorage.getItem(THEME_STORAGE_KEY);
		if (v === 'light' || v === 'dark') return v;
	} catch {}
}

function apply(dark: boolean) {
	document.documentElement.classList.toggle('dark', dark);
	document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

export function isDark() {
	return document.documentElement.classList.contains('dark');
}

export function toggleTheme() {
	const dark = !isDark();
	apply(dark);
	try {
		localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
	} catch {}
}

// no choice yet: follow the system as it changes
media().addEventListener('change', (e) => {
	if (!stored()) apply(e.matches);
});
