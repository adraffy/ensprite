// The image being edited, with undo. It's kept in localStorage, so a reload doesn't lose a drawing.

import { useCallback, useEffect, useState } from 'react';
import { type Bitmap, blank, same } from './bitmap';

const KEY = 'ensprite.draft';
const HISTORY = 200;

function restore(): Bitmap {
	try {
		const b = JSON.parse(localStorage.getItem(KEY)!) as Bitmap;
		if (b.pixels.length === b.size * b.size) return b;
	} catch {}
	return blank(16);
}

type State = { past: Bitmap[]; now: Bitmap; future: Bitmap[] };

export type Editor = {
	bitmap: Bitmap;
	/** `since`: if the last change was made to this one, replace that change (a color being dragged is one undo step) */
	set: (next: Bitmap | ((now: Bitmap) => Bitmap), since?: Bitmap) => void;
	undo?: () => void;
	redo?: () => void;
};

export function useEditor(): Editor {
	const [state, setState] = useState<State>(() => ({ past: [], now: restore(), future: [] }));
	const { past, now, future } = state;
	useEffect(() => {
		try {
			localStorage.setItem(KEY, JSON.stringify(now));
		} catch {}
	}, [now]);
	const set = useCallback((next: Bitmap | ((now: Bitmap) => Bitmap), since?: Bitmap) => {
		setState((s) => {
			const now = typeof next === 'function' ? next(s.now) : next;
			if (same(now, s.now)) return s;
			if (since && s.past.at(-1) === since) return same(now, since) ? { past: s.past.slice(0, -1), now: since, future: [] } : { ...s, now, future: [] };
			return { past: [...s.past.slice(-HISTORY), s.now], now, future: [] };
		});
	}, []);
	const undo = useCallback(() => {
		setState((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, future: [s.now, ...s.future] } : s));
	}, []);
	const redo = useCallback(() => {
		setState((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s));
	}, []);
	return { bitmap: now, set, undo: past.length ? undo : undefined, redo: future.length ? redo : undefined };
}
