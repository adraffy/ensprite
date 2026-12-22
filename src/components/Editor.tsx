// The pixel editor: draw, fill, pick; colors; size.

import { Fragment, type PointerEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	EraserIcon,
	FlipHorizontal2Icon,
	FlipVertical2Icon,
	CropIcon,
	Grid3x3Icon,
	ImageUpIcon,
	type LucideIcon,
	PaintBucketIcon,
	PaletteIcon,
	PencilIcon,
	PipetteIcon,
	Redo2Icon,
	ScalingIcon,
	Trash2Icon,
	Undo2Icon,
} from 'lucide-react';
import { Choice } from '@/components/Choice';
import { ExportMenu } from '@/components/ExportMenu';
import { BitmapCanvas, CHECKER } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { type Bitmap, blank, CLEAR, fill, flipX, flipY, fromHex, inksOf, line, recolor, rotate, toHex, trim } from '@/lib/bitmap';
import { describeSize, MAX_COLORS, type Sprite } from '@/lib/codec';
import { PICO8 } from '@/lib/palettes';
import type { Editor as EditorState } from '@/lib/useEditor';
import { cn } from '@/lib/utils';

type Tool = 'pencil' | 'eraser' | 'fill' | 'pick';

const TOOLS: [tool: Tool, icon: LucideIcon, key: string, title: string][] = [
	['pencil', PencilIcon, 'b', 'Draw (B)'],
	['eraser', EraserIcon, 'e', 'Erase (E)'],
	['fill', PaintBucketIcon, 'g', 'Fill (G), hold Shift: that color everywhere'],
	['pick', PipetteIcon, 'i', 'Pick a color (I, or hold Alt)'],
];

/** the parts of the icons that are filled in: the pencil's tip and the bucket's paint with the color to draw with */
const TINTS: Partial<Record<Tool, { d: string; className?: string }>> = {
	pencil: { d: 'M6.842 13.174l-3 3a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497l3-3z' },
	eraser: { d: 'M8 21a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21z', className: 'fill-pink-300 dark:fill-pink-400/80' },
	fill: {
		d: 'M2.041 12h16.951l-6.94 6.944a3.615 3.615 0 0 1-5.112 0l-3.888-3.888A3.615 3.615 0 0 1 2.041 12zM21.145 18.38A3.34 3.34 0 0 1 20 16.5a3.3 3.3 0 0 1-1.145 1.88c-.575.46-.855 1.02-.855 1.595A2 2 0 0 0 20 22a2 2 0 0 0 2-2.025c0-.58-.285-1.13-.855-1.595',
	},
};

/** a tool's icon, tinted unless it's the selected one (white on blue) */
function ToolIcon({ tool, icon: Icon, color, selected }: { tool: Tool; icon: LucideIcon; color: number; selected: boolean }) {
	const tint = selected ? undefined : TINTS[tool];
	return (
		<span className="grid *:col-start-1 *:row-start-1">
			{tint && (
				<svg viewBox="0 0 24 24" aria-hidden className={tint.className} fill={color === CLEAR ? 'none' : toHex(color)}>
					<path d={tint.d} />
				</svg>
			)}
			<Icon />
		</span>
	);
}

/** a tilted box and which way it turns, in lucide's style (its own rotate icons look like reload) */
const RotateIcon = () => (
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
		<rect x="4.5" y="9.5" width="10" height="10" rx="1.5" transform="rotate(20 9.5 14.5)" />
		<path d="M12.5 3a7.5 7.5 0 0 1 7.5 7.5v1" />
		<path d="m17 8.5 3 3 3-3" />
	</svg>
);

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const UNDO = IS_MAC ? '⌘Z' : 'Ctrl Z';
const REDO = IS_MAC ? '⇧⌘Z' : 'Ctrl Y';

/** a tool's shortcut, in its button's corner (not on touch screens: no keyboard) */
const Key = ({ children }: { children: string }) => (
	<span aria-hidden className="absolute right-1 bottom-0.5 text-[9px] leading-none font-medium tracking-tight opacity-70 pointer-coarse:hidden">
		{children}
	</span>
);

/** the size of the paint tools (Choice's `large`) */
function IconButton({
	title,
	shortcut,
	onClick,
	disabled,
	className,
	children,
}: {
	title: string;
	/** in the tooltip */
	shortcut?: string;
	onClick?: () => void;
	disabled?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const label = shortcut ? `${title} (${shortcut})` : title;
	return (
		<Button variant="ghost" size="icon" title={label} aria-label={title} disabled={disabled} onClick={onClick} className={cn('relative size-10 rounded-md text-muted-foreground hover:text-foreground [&_svg]:size-5.5!', className)}>
			{children}
		</Button>
	);
}

/** buttons that belong together, in one border (like Choice) */
function Group({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div role="group" aria-label={label} className="inline-flex rounded-lg border border-input bg-background p-0.5">
			{children}
		</div>
	);
}

function Swatch({ color, selected, onClick }: { color: number; selected: boolean; onClick: () => void }) {
	const name = color === CLEAR ? 'Transparent' : toHex(color);
	return (
		<button
			type="button"
			title={name}
			aria-label={name}
			aria-pressed={selected}
			onClick={onClick}
			style={color === CLEAR ? undefined : { background: toHex(color) }}
			className={cn('size-6 rounded-md border border-black/20 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:border-white/20', color === CLEAR && CHECKER, selected && 'ring-2 ring-ens-blue ring-offset-1 ring-offset-background')}
		/>
	);
}

/** the color to draw with, as large as the tools it's beside */
function CurrentColor({ value, onChange }: { value: number; onChange: (color: number) => void }) {
	const title = 'The color to draw with';
	return (
		<label
			title={title}
			style={value === CLEAR ? undefined : { background: toHex(value) }}
			className={cn('relative size-10 cursor-pointer rounded-lg border-2 border-background ring-1 ring-input hover:ring-ens-blue has-focus-visible:ring-3 has-focus-visible:ring-ring/50', value === CLEAR && CHECKER)}
		>
			<input type="color" aria-label={title} value={value === CLEAR ? '#000000' : toHex(value)} onChange={(e) => onChange(fromHex(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />
		</label>
	);
}

/** a color input that looks like a button */
function ColorButton({ value, title, onChange, children }: { value: number; title: string; onChange: (color: number) => void; children: ReactNode }) {
	return (
		<label title={title} className="relative flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-1.5 text-xs font-medium hover:bg-muted dark:bg-input/30 dark:hover:bg-input/50">
			<span className={cn('size-3.5 rounded-sm border border-black/20 dark:border-white/20', value === CLEAR && CHECKER)} style={value === CLEAR ? undefined : { background: toHex(value) }} />
			{children}
			<input type="color" aria-label={title} value={value === CLEAR ? '#000000' : toHex(value)} onChange={(e) => onChange(fromHex(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />
		</label>
	);
}

/** the buttons at the bottom: as high as the paint tools */
const LARGE = 'h-10 px-4 text-sm [&_svg]:size-5!';

export function Editor({
	editor,
	sprite,
	address,
	hidden,
	onImport,
	onResize,
	onPalette,
}: {
	editor: EditorState;
	/** what's drawn, undefined: too many colors */
	sprite?: Sprite;
	/** the link of the sprite that's open, if it's as it was */
	address: string;
	/** something else is in its place (it stays, to keep the tool and color) */
	hidden: boolean;
	onImport: (file: File) => void;
	onResize: () => void;
	onPalette: () => void;
}) {
	const { bitmap, set, undo, redo } = editor;
	const { size } = bitmap;
	const [tool, setTool] = useState<Tool>('pencil');
	const [color, setColor] = useState(PICO8[8]);
	/** transparent was picked: the bucket fills with it (the pencil never draws with it, that's the eraser) */
	const [clear, setClear] = useState(false);
	const [grid, setGrid] = useState(true);
	/** the stroke being drawn: one undo step */
	const [draft, setDraft] = useState<Bitmap>();
	const [hover, setHover] = useState<[x: number, y: number]>();
	const last = useRef<[x: number, y: number] | undefined>(undefined);
	const file = useRef<HTMLInputElement>(null);
	const shown = draft ?? bitmap;
	const inks = useMemo(() => inksOf(bitmap), [bitmap]);
	const empty = bitmap.pixels.every((c) => c === CLEAR);

	const selectTool = useCallback((tool: Tool) => {
		setTool(tool);
		if (tool === 'pencil') setClear(false);
	}, []);
	const choose = (c: number) => {
		setClear(c === CLEAR);
		if (c === CLEAR) {
			if (tool !== 'fill') setTool('eraser');
		} else {
			setColor(c);
			if (tool === 'eraser' || tool === 'pick') setTool('pencil');
		}
	};

	useEffect(() => {
		if (hidden) return;
		const onKey = (e: KeyboardEvent) => {
			if ((e.target as HTMLElement).closest('input:not([type=range]), textarea, [role=dialog], [role=listbox]')) return;
			const key = e.key.toLowerCase();
			if (e.metaKey || e.ctrlKey) {
				if (key === 'z') {
					e.preventDefault();
					(e.shiftKey ? redo : undo)?.();
				} else if (key === 'y') {
					e.preventDefault();
					redo?.();
				}
				return;
			}
			const tool = TOOLS.find(([, , k]) => k === key);
			if (tool && !e.altKey) selectTool(tool[0]);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [undo, redo, hidden, selectTool]);

	const cell = (e: PointerEvent): [x: number, y: number] => {
		const box = e.currentTarget.getBoundingClientRect();
		return [Math.floor(((e.clientX - box.left) / box.width) * size), Math.floor(((e.clientY - box.top) / box.height) * size)];
	};
	const pick = (x: number, y: number) => {
		const c = bitmap.pixels[y * size + x];
		if (c !== undefined) choose(c);
	};
	const ink = tool === 'eraser' || (tool === 'fill' && clear) ? CLEAR : color;

	const swatch = (c: number) => <Swatch key={c} color={c} selected={c === ink} onClick={() => choose(c)} />;

	const down = (e: PointerEvent<HTMLDivElement>) => {
		if (e.button !== 0) return;
		const [x, y] = cell(e);
		if (x < 0 || y < 0 || x >= size || y >= size) return;
		if (tool === 'pick' || e.altKey) return pick(x, y);
		if (tool === 'fill') return set(e.shiftKey ? recolor(bitmap, bitmap.pixels[y * size + x], ink) : fill(bitmap, x, y, ink));
		e.currentTarget.setPointerCapture(e.pointerId);
		last.current = [x, y];
		setDraft(line(bitmap, x, y, x, y, ink));
	};
	const move = (e: PointerEvent<HTMLDivElement>) => {
		const [x, y] = cell(e);
		setHover(x >= 0 && y >= 0 && x < size && y < size ? [x, y] : undefined);
		if (!last.current) return;
		const [X, Y] = last.current;
		last.current = [x, y];
		if (X !== x || Y !== y) setDraft((d) => d && line(d, X, Y, x, y, ink));
	};
	const up = () => {
		if (!last.current) return;
		last.current = undefined;
		if (draft) set(draft);
		setDraft(undefined);
	};

	return (
		<Panel title="Editor" icon={<PencilIcon />} className={hidden ? 'hidden' : undefined}>
			<div className="grid gap-3 px-3 pt-2 pb-3">
				<div className="flex flex-wrap items-center gap-2">
					<CurrentColor value={tool === 'fill' ? ink : color} onChange={choose} />
					<Choice look="large" label="Tool" value={tool} options={TOOLS.map(
							([t, icon, key, title]) =>
								[
									t,
									<Fragment key={t}>
										<ToolIcon tool={t} icon={icon} color={t === 'fill' && clear ? CLEAR : color} selected={t === tool} />
										<Key>{key.toUpperCase()}</Key>
									</Fragment>,
									title,
								] as const,
						)} onChange={selectTool} />
					<Group label="History">
						<IconButton title="Undo" shortcut={UNDO} disabled={!undo} onClick={undo}>
							<Undo2Icon />
						</IconButton>
						<IconButton title="Redo" shortcut={REDO} disabled={!redo} onClick={redo}>
							<Redo2Icon />
						</IconButton>
					</Group>
					<Group label="Transform">
						<IconButton title="Flip horizontally" onClick={() => set(flipX(bitmap))}>
							{/* (lucide names these by the mirror's direction, not the flip's) */}
							<FlipVertical2Icon />
						</IconButton>
						<IconButton title="Flip vertically" onClick={() => set(flipY(bitmap))}>
							<FlipHorizontal2Icon />
						</IconButton>
						<IconButton title="Rotate clockwise" onClick={() => set(rotate(bitmap))}>
							<RotateIcon />
						</IconButton>
						<IconButton title="Trim: crop to the art and center it" onClick={() => set(trim(bitmap))}>
							<CropIcon />
						</IconButton>
					</Group>
					{/* away from the others, so it isn't hit by accident */}
					<IconButton
						title="Clear"
						disabled={empty}
						onClick={() => set(blank(size))}
						className="ml-auto hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-950 dark:hover:text-red-400"
					>
						<Trash2Icon />
					</IconButton>
				</div>

				<div
					className={cn('relative mx-auto aspect-square w-full max-w-[min(36rem,75svh)] touch-none overflow-hidden rounded-md border select-none', CHECKER, tool === 'pick' ? 'cursor-crosshair' : 'cursor-cell')}
					onPointerDown={down}
					onPointerMove={move}
					onPointerUp={up}
					onPointerCancel={up}
					onPointerLeave={() => setHover(undefined)}
					data-testid="canvas"
				>
					<BitmapCanvas bitmap={shown} className="absolute inset-0 size-full" />
					{grid && (
						<div
							className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgb(128_128_128/0.35)_1px,transparent_1px),linear-gradient(to_bottom,rgb(128_128_128/0.35)_1px,transparent_1px)]"
							style={{ backgroundSize: `${100 / size}% ${100 / size}%` }}
						/>
					)}
					{hover && (
						<div
							className="pointer-events-none absolute border-2 border-white mix-blend-difference"
							style={{ width: `${100 / size}%`, height: `${100 / size}%`, left: `${(hover[0] * 100) / size}%`, top: `${(hover[1] * 100) / size}%` }}
						/>
					)}
				</div>

				{/* close to the canvas, and its middle is the canvas's, whatever is beside it */}
				<div className="-mt-2 grid min-h-6 grid-cols-[1fr_auto_1fr] items-center gap-2 *:first:justify-self-start">
					<div>
						{inks.includes(color) && (
							<ColorButton
								value={color}
								title="Change this color everywhere in the image"
								onChange={(c) => {
									set(recolor(bitmap, color, c));
									setColor(c);
								}}
							>
								Recolor
							</ColorButton>
						)}
					</div>
					<div className="flex items-center gap-1.5">
						<Button variant="ghost" size="icon-xs" title="Grid lines" aria-label="Grid lines" aria-pressed={grid} onClick={() => setGrid(!grid)} className={cn('[&_svg]:size-4!', grid ? 'bg-muted dark:bg-input/70' : 'text-muted-foreground')}>
							<Grid3x3Icon />
						</Button>
						<span className="text-sm text-muted-foreground" title={`At most ${MAX_COLORS} colors, counting transparent`}>
							{describeSize(size, inks.length)}
						</span>
					</div>
				</div>
				{inks.length > 0 && (
					<>
						<div className="flex flex-wrap gap-1.5" role="group" aria-label="Colors in the image, most used first">
							{inks.map(swatch)}
						</div>
						<div className="flex items-center gap-2 text-xs leading-none text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">more colors</div>
					</>
				)}
				<div className="flex flex-wrap gap-1.5" role="group" aria-label="More colors">
					{PICO8.filter((c) => !inks.includes(c)).map(swatch)}
					{swatch(CLEAR)}
				</div>

				<div className="grid grid-cols-2 gap-2 sm:flex">
					<Button variant="outline" size="lg" className={LARGE} onClick={onResize} title="Another size">
						<ScalingIcon /> Resize
					</Button>
					<Button variant="outline" size="lg" className={LARGE} onClick={onPalette} title="Another palette, fewer colors, dithering, brightness">
						<PaletteIcon /> Palette
					</Button>
					<Button variant="outline" size="lg" className={cn(LARGE, 'sm:ml-auto')} onClick={() => file.current!.click()} title="An image. Or paste (⌘V) or drop one anywhere">
						<ImageUpIcon /> Import
					</Button>
					<ExportMenu bitmap={bitmap} sprite={sprite} address={address} disabled={empty} className={LARGE} />
					<input
						ref={file}
						type="file"
						accept="image/*"
						hidden
						onChange={(e) => {
							const picked = e.target.files?.[0];
							if (picked) onImport(picked);
							e.target.value = '';
						}}
					/>
				</div>
			</div>
		</Panel>
	);
}
