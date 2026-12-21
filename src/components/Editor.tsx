// The pixel editor: draw, fill, pick; colors; size.

import { Fragment, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
	EraserIcon,
	FlipHorizontal2Icon,
	FlipVertical2Icon,
	CropIcon,
	Grid3x3Icon,
	ImageUpIcon,
	type LucideIcon,
	PaintBucketIcon,
	PencilIcon,
	PipetteIcon,
	Redo2Icon,
	RotateCwIcon,
	Trash2Icon,
	Undo2Icon,
} from 'lucide-react';
import { Choice } from '@/components/Choice';
import { BitmapCanvas, CHECKER } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type Bitmap, blank, CLEAR, colorsOf, fill, flipX, flipY, fromHex, line, recolor, resizeCanvas, rotate, scale, SIZES, toHex, trim } from '@/lib/bitmap';
import { MAX_COLORS, MAX_SIZE } from '@/lib/codec';
import { PICO8 } from '@/lib/palettes';
import type { Editor as EditorState } from '@/lib/useEditor';
import { cn } from '@/lib/utils';

type Tool = 'pencil' | 'eraser' | 'fill' | 'pick';

const TOOLS: [tool: Tool, icon: LucideIcon, key: string, title: string][] = [
	['pencil', PencilIcon, 'b', 'Draw (B)'],
	['eraser', EraserIcon, 'e', 'Erase (E)'],
	['fill', PaintBucketIcon, 'g', 'Fill (G)'],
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

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const UNDO = IS_MAC ? '⌘Z' : 'Ctrl Z';
const REDO = IS_MAC ? '⇧⌘Z' : 'Ctrl Y';

/** a tool's shortcut, in its button's corner (not on touch screens: no keyboard) */
const Key = ({ children }: { children: string }) => (
	<span aria-hidden className="absolute right-1 bottom-0.5 text-[9px] leading-none font-medium tracking-tight opacity-70 pointer-coarse:hidden">
		{children}
	</span>
);

/** the size of the paint tools (Choice's large) */
function IconButton({
	title,
	shortcut,
	onClick,
	disabled,
	on,
	className,
	children,
}: {
	title: string;
	/** in the tooltip */
	shortcut?: string;
	onClick?: () => void;
	disabled?: boolean;
	on?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const label = shortcut ? `${title} (${shortcut})` : title;
	return (
		<Button variant="ghost" size="icon" title={label} aria-label={title} aria-pressed={on} disabled={disabled} onClick={onClick} className={cn('relative size-10 rounded-md text-muted-foreground hover:text-foreground [&_svg]:size-5.5!', on && 'bg-muted text-foreground dark:bg-input/70', className)}>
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

/** a color input that looks like a button */
function ColorButton({ value, title, onChange, children }: { value: number; title: string; onChange: (color: number) => void; children: ReactNode }) {
	return (
		<label title={title} className="relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-background px-2 text-[0.8rem] font-medium hover:bg-muted dark:bg-input/30 dark:hover:bg-input/50">
			<span className={cn('size-4 rounded border border-black/20 dark:border-white/20', value === CLEAR && CHECKER)} style={value === CLEAR ? undefined : { background: toHex(value) }} />
			{children}
			<input type="color" aria-label={title} value={value === CLEAR ? '#000000' : toHex(value)} onChange={(e) => onChange(fromHex(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />
		</label>
	);
}

export function Editor({ editor, corner, onImport }: { editor: EditorState; corner?: ReactNode; onImport: (file: File) => void }) {
	const { bitmap, set, undo, redo } = editor;
	const { size } = bitmap;
	const [tool, setTool] = useState<Tool>('pencil');
	const [color, setColor] = useState(PICO8[8]);
	const [grid, setGrid] = useState(true);
	const [stretch, setStretch] = useState(true);
	const [customSize, setCustomSize] = useState('');
	/** the stroke being drawn: one undo step */
	const [draft, setDraft] = useState<Bitmap>();
	const [hover, setHover] = useState<[x: number, y: number]>();
	const last = useRef<[x: number, y: number] | undefined>(undefined);
	const file = useRef<HTMLInputElement>(null);
	const shown = draft ?? bitmap;
	const colors = useMemo(() => colorsOf(bitmap), [bitmap]);

	useEffect(() => {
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
			if (tool && !e.altKey) setTool(tool[0]);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [undo, redo]);

	const cell = (e: PointerEvent): [x: number, y: number] => {
		const box = e.currentTarget.getBoundingClientRect();
		return [Math.floor(((e.clientX - box.left) / box.width) * size), Math.floor(((e.clientY - box.top) / box.height) * size)];
	};
	const pick = (x: number, y: number) => {
		const c = bitmap.pixels[y * size + x];
		if (c === undefined) return;
		if (c === CLEAR) setTool('eraser');
		else {
			setColor(c);
			if (tool === 'pick' || tool === 'eraser') setTool('pencil');
		}
	};
	const ink = tool === 'eraser' ? CLEAR : color;

	const down = (e: PointerEvent<HTMLDivElement>) => {
		if (e.button !== 0) return;
		const [x, y] = cell(e);
		if (x < 0 || y < 0 || x >= size || y >= size) return;
		if (tool === 'pick' || e.altKey) return pick(x, y);
		if (tool === 'fill') return set(fill(bitmap, x, y, ink));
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

	const resize = (n: number) => n !== size && set((stretch ? scale : resizeCanvas)(bitmap, n));

	return (
		<Panel title="Editor" icon={<PencilIcon />} corner={corner}>
			<div className="grid gap-3 px-3 pt-2 pb-3">
				<div className="flex flex-wrap items-center gap-2">
					<Choice large label="Tool" value={tool} options={TOOLS.map(
							([t, icon, key, title]) =>
								[
									t,
									<Fragment key={t}>
										<ToolIcon tool={t} icon={icon} color={color} selected={t === tool} />
										<Key>{key.toUpperCase()}</Key>
									</Fragment>,
									title,
								] as const,
						)} onChange={setTool} />
					<Group label="History">
						<IconButton
							title="Clear"
							onClick={() => set(blank(size))}
							className="text-red-600 hover:bg-red-100 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950 dark:hover:text-red-300"
						>
							<Trash2Icon />
						</IconButton>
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
						<IconButton title="Rotate" onClick={() => set(rotate(bitmap))}>
							<RotateCwIcon />
						</IconButton>
						<IconButton title="Trim: crop to the art and center it" onClick={() => set(trim(bitmap))}>
							<CropIcon />
						</IconButton>
					</Group>
					<IconButton title="Grid lines" on={grid} onClick={() => setGrid(!grid)} className="ml-auto">
						<Grid3x3Icon />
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

				<div className="flex flex-wrap items-center gap-2">
					<ColorButton value={color} title="The color to draw with" onChange={(c) => {
						setColor(c);
						if (tool === 'eraser' || tool === 'pick') setTool('pencil');
					}}>
						Color
					</ColorButton>
					{colors.includes(color) && (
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
					<span className="ml-auto text-sm text-muted-foreground">
						{colors.length} of {MAX_COLORS} colors
					</span>
				</div>
				<div className="flex flex-wrap gap-1.5" role="group" aria-label="Colors in the image">
					{[...new Set([...colors.filter((c) => c !== CLEAR), ...PICO8])].map((c) => (
						<Swatch
							key={c}
							color={c}
							selected={tool !== 'eraser' && c === color}
							onClick={() => {
								setColor(c);
								if (tool === 'eraser' || tool === 'pick') setTool('pencil');
							}}
						/>
					))}
					<Swatch color={CLEAR} selected={tool === 'eraser'} onClick={() => setTool('eraser')} />
				</div>

				<div className="flex flex-wrap items-center gap-2 text-sm">
					<span className="text-muted-foreground">Size</span>
					<Choice label="Size" value={size} options={SIZES.map((n) => [n, String(n)] as const)} onChange={resize} />
					<Input
						className="h-7 w-16"
						inputMode="numeric"
						placeholder={String(size)}
						aria-label="Another size"
						title={`Another size, 1 to ${MAX_SIZE}: press Enter`}
						value={customSize}
						onChange={(e) => setCustomSize(e.target.value.replace(/\D/g, ''))}
						onKeyDown={(e) => {
							if (e.key !== 'Enter' || !Number(customSize)) return;
							resize(Math.min(MAX_SIZE, Number(customSize)));
							setCustomSize('');
						}}
					/>
					<Choice
						label="How to resize"
						value={stretch ? 'scale' : 'canvas'}
						options={[
							['scale', 'Scale', 'Stretch or shrink the image'],
							['canvas', 'Canvas', 'Grow or crop around the middle'],
						]}
						onChange={(v) => setStretch(v === 'scale')}
					/>
					<Button variant="outline" size="sm" className="ml-auto" onClick={() => file.current!.click()} title="Or paste (⌘V) or drop an image anywhere">
						<ImageUpIcon /> Import image
					</Button>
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
