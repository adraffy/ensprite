// The image being edited, with undo. It's kept in localStorage, so a reload doesn't lose a drawing.

import { useCallback, useEffect, useState } from 'react';
import { type Bitmap, blank } from './bitmap';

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
	set: (next: Bitmap | ((now: Bitmap) => Bitmap)) => void;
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
	const set = useCallback((next: Bitmap | ((now: Bitmap) => Bitmap)) => {
		setState((s) => {
			const now = typeof next === 'function' ? next(s.now) : next;
			if (now === s.now || (now.size === s.now.size && now.pixels.every((c, i) => c === s.now.pixels[i]))) return s;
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
