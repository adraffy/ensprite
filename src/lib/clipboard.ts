/** Copy text, falling back to execCommand when the async Clipboard API is unavailable or denied. */
export async function copyText(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		return;
	} catch {
		// fall through
	}
	const ta = document.createElement('textarea');
	ta.value = text;
	ta.setAttribute('readonly', '');
	ta.style.position = 'fixed';
	ta.style.opacity = '0';
	// inside a modal dialog: a textarea outside it can't take focus (the dialog's focus trap), so the copy fails
	(document.activeElement?.closest('[role="dialog"]') ?? document.body).append(ta);
	ta.select();
	try {
		if (!document.execCommand('copy')) throw new Error('copy failed');
	} finally {
		ta.remove();
	}
}
