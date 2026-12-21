/** background + border colors for rows and panels */
export const TONES = {
	default: 'bg-card',
	norm: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-900',
	warn: 'bg-yellow-50 border-yellow-300 dark:bg-yellow-950/30 dark:border-yellow-800',
	error: 'bg-red-50 border-red-300 border-dashed text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-300',
	record: 'bg-sky-50 border-sky-200 dark:bg-sky-950/40 dark:border-sky-900',
	/** minty green */
	addrs: 'bg-[#eafaf3] border-[#a8e6cc] dark:bg-[#0d2a20] dark:border-[#1f5c45]',
	/** light purple-blue */
	texts: 'bg-[#eef0ff] border-[#c3c8f5] dark:bg-[#171a3a] dark:border-[#3a3f7a]',
	/** yellow */
	request: 'bg-[#fffbdb] border-[#e9d84f] dark:bg-[#25220a] dark:border-[#6b621a]',
	/** violet */
	signed: 'bg-violet-50 border-violet-200 dark:bg-[#1e1530] dark:border-violet-900',
	/** brown */
	calldata: 'bg-[#faf4ec] border-[#d9bfa3] dark:bg-[#241a10] dark:border-[#5c4128]',
	/** pale yellow */
	instructions: 'bg-[#ffffe6] border-[#e6dc9a] dark:bg-[#22200c] dark:border-[#4d4720]',
	/** purple */
	primary: 'bg-purple-50 border-purple-300 dark:bg-[#211030] dark:border-purple-800',
	/** light blue */
	legend: 'bg-sky-50/70 border-sky-200 dark:bg-sky-950/25 dark:border-sky-900',
	/** lime */
	avail: 'bg-lime-50 border-lime-300 dark:bg-lime-950/30 dark:border-lime-800',
} as const;

export type Tone = keyof typeof TONES;
