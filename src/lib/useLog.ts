// The log of a wallet run, shown by LogView.

import { useCallback, useRef, useState } from 'react';
import type { LogEntry } from '@/lib/tx';

/** the log's entries, and adding one (an entry with an id replaces the earlier one with it, eg. a countdown) */
export function useLog() {
	const ref = useRef<LogEntry[]>([]);
	const [entries, setEntries] = useState<LogEntry[]>([]);
	const add = useCallback((e: Omit<LogEntry, 't'>) => {
		const entry = { ...e, t: performance.now() };
		const i = e.id ? ref.current.findIndex((x) => x.id === e.id) : -1;
		ref.current = i >= 0 ? ref.current.map((x, j) => (j === i ? { ...entry, t: x.t } : x)) : [...ref.current, entry];
		setEntries(ref.current);
	}, []);
	/** start over (with these lines) */
	const reset = useCallback((first: Omit<LogEntry, 't'>[] = []) => {
		ref.current = first.map((e) => ({ ...e, t: performance.now() }));
		setEntries(ref.current);
	}, []);
	return { entries, add, reset };
}
