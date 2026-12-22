// The pixel editor: draw, fill, pick; colors; size.

import { type ComponentProps, type ComponentType, Fragment, type PointerEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	EllipsisIcon,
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
import { DropdownMenu, Popover } from 'radix-ui';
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

/** the pick tool's icon as a cursor, outlined to show on any color; it picks what's under its tip */
const DROPPER = (() => {
	const tube = 'm12 9-8.414 8.414A2 2 0 0 0 3 18.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 3.828 21h1.344a2 2 0 0 0 1.414-.586L15 12';
	const bulb = 'm18 9 .4.4a1 1 0 1 1-3 3l-3.8-3.8a1 1 0 1 1 3-3l.4.4 3.4-3.4a1 1 0 1 1 3 3z';
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="-1 -1 26 26" stroke-linecap="round" stroke-linejoin="round"><g fill="#fff" stroke="#fff" stroke-width="5"><path d="${tube}"/><path d="${bulb}"/></g><g stroke="#000" stroke-width="2"><path d="${tube}M2 22l.414-.414" fill="none"/><path d="${bulb}"/></g></svg>`;
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 23, crosshair`;
})();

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

/** this color becomes another */
const RecolorIcon = ({ color }: { color: number }) => (
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
		<rect x="3" y="3" width="9" height="9" rx="2" fill={color === CLEAR ? 'none' : toHex(color)} />
		<rect x="12" y="15" width="9" height="6" rx="2" />
		<path d="M16 5h.5A2.5 2.5 0 0 1 19 7.5V11" />
		<path d="m16.5 9 2.5 2.5L21.5 9" />
	</svg>
);

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const UNDO = IS_MAC ? '⌘Z' : 'Ctrl Z';
const REDO = IS_MAC ? '⇧⌘Z' : 'Ctrl Y';
const PASTE = IS_MAC ? '⌘V' : 'Ctrl V';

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
	className,
	children,
	...props
}: Omit<ComponentProps<typeof Button>, 'title'> & {
	title: string;
	/** in the tooltip */
	shortcut?: string;
}) {
	const label = shortcut ? `${title} (${shortcut})` : title;
	return (
		<Button variant="ghost" size="icon" title={label} aria-label={title} {...props} className={cn('relative h-9 w-(--tool) rounded-md text-muted-foreground transition-colors hover:text-foreground pointer-coarse:h-10 @min-[36rem]:h-10 [&_svg]:size-5! @min-[36rem]:[&_svg]:size-5.5!', className)}>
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
			className={cn('relative size-9 shrink-0 cursor-pointer @min-[36rem]:size-10 rounded-lg border-2 border-background ring-1 ring-input hover:ring-ens-blue has-focus-visible:ring-3 has-focus-visible:ring-ring/50', value === CLEAR && CHECKER)}
		>
			<input type="color" aria-label={title} value={value === CLEAR ? '#000000' : toHex(value)} onChange={(e) => onChange(fromHex(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />
		</label>
	);
}

/** change a color everywhere in the image: to one of the swatches, or any other */
function Recolor({ bitmap, set, color, onColor, inks }: { bitmap: Bitmap; set: EditorState['set']; color: number; onColor: (color: number) => void; inks: number[] }) {
	/** while it's open: the image as it was, the color to change, and to what. What's picked is always done to that image,
	 * so it's one undo step, and dragging past another of its colors doesn't join the two */
	const [state, setState] = useState<{ base: Bitmap; inks: number[]; from: number; to: number }>();
	const change = (to: number) => {
		const { base, from } = state!;
		set(recolor(base, from, to), base);
		onColor(to === CLEAR ? from : to);
		setState({ ...state!, to });
	};
	const swatch = (c: number) => (
		<Swatch
			key={c}
			color={c}
			selected={c === state!.to}
			onClick={() => {
				change(c);
				setState(undefined);
			}}
		/>
	);
	// (modal: a click beside it closes it, and doesn't draw)
	return (
		<Popover.Root modal open={!!state} onOpenChange={(open) => setState(open ? { base: bitmap, inks, from: color, to: color } : undefined)}>
			<Popover.Trigger asChild>
				<IconButton title="Recolor: change this color everywhere in the image" disabled={!inks.includes(color)} className="w-7 aria-expanded:bg-muted aria-expanded:text-foreground">
					<RecolorIcon color={color} />
				</IconButton>
			</Popover.Trigger>
			<Popover.Portal>
				{state && (
					<Popover.Content
						align="start"
						sideOffset={4}
						collisionPadding={8}
						aria-label="Recolor"
						className="z-50 grid max-h-(--radix-popover-content-available-height) gap-2 overflow-y-auto rounded-lg bg-popover p-2.5 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none"
					>
						<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
							Change <ColorDot color={state.from} /> everywhere to
						</div>
						{state.inks.length > 1 && (
							<>
								<div className={SWATCHES} role="group" aria-label="To another color of the image">
									{state.inks.filter((c) => c !== state.from).map(swatch)}
								</div>
								<MoreColors />
							</>
						)}
						<div className={SWATCHES} role="group" aria-label="To a new color">
							{PICO8.filter((c) => !state.inks.includes(c)).map(swatch)}
							{swatch(CLEAR)}
						</div>
						<label className="relative flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-input bg-background text-xs font-medium hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50">
							<PaletteIcon className="size-3.5" /> Other color…
							<input type="color" aria-label="Other color" value={toHex(state.to)} onChange={(e) => change(fromHex(e.target.value))} className="absolute inset-0 size-full cursor-pointer opacity-0" />
						</label>
					</Popover.Content>
				)}
			</Popover.Portal>
		</Popover.Root>
	);
}

const SWATCHES = 'grid grid-cols-[repeat(8,auto)] justify-start gap-1.5';

const ColorDot = ({ color }: { color: number }) => <span className="size-3.5 rounded-sm border border-black/20 dark:border-white/20" style={{ background: toHex(color) }} />;

const MoreColors = () => (
	<div className="flex items-center gap-2 text-xs leading-none text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">more colors</div>
);

const TRANSFORMS: [title: string, Icon: ComponentType, change: (bitmap: Bitmap) => Bitmap][] = [
	// (lucide names these by the mirror's direction, not the flip's)
	['Flip horizontally', FlipVertical2Icon, flipX],
	['Flip vertically', FlipHorizontal2Icon, flipY],
	['Rotate clockwise', RotateIcon, rotate],
	['Trim: crop to the art and center it', CropIcon, trim],
];

/** the same, where there's no room for them */
function TransformMenu({ bitmap, set, className }: { bitmap: Bitmap; set: EditorState['set']; className?: string }) {
	return (
		<DropdownMenu.Root>
			<DropdownMenu.Trigger asChild>
				<IconButton title="Flip, rotate, trim" className={cn('aria-expanded:bg-muted aria-expanded:text-foreground', className)}>
					<EllipsisIcon />
				</IconButton>
			</DropdownMenu.Trigger>
			<DropdownMenu.Portal>
				<DropdownMenu.Content align="end" sideOffset={4} collisionPadding={8} className="z-50 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
					{TRANSFORMS.map(([title, Icon, change]) => (
						<DropdownMenu.Item
							key={title}
							onSelect={() => set(change(bitmap))}
							className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-2 text-sm outline-none select-none focus:bg-accent [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
						>
							<Icon />
							{title}
						</DropdownMenu.Item>
					))}
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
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
	/** Alt is held: a click picks a color, whatever the tool */
	const [alt, setAlt] = useState(false);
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
			if ((e.target as HTMLElement).closest('input:not([type=range], [type=color]), textarea, [role=dialog], [role=listbox]')) return;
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

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => setAlt(e.altKey);
		// released in another window (Alt+Tab): there's no keyup
		const onBlur = () => setAlt(false);
		window.addEventListener('keydown', onKey);
		window.addEventListener('keyup', onKey);
		window.addEventListener('blur', onBlur);
		return () => {
			window.removeEventListener('keydown', onKey);
			window.removeEventListener('keyup', onKey);
			window.removeEventListener('blur', onBlur);
		};
	}, []);

	const cell = (e: PointerEvent): [x: number, y: number] => {
		const box = e.currentTarget.getBoundingClientRect();
		return [Math.floor(((e.clientX - box.left) / box.width) * size), Math.floor(((e.clientY - box.top) / box.height) * size)];
	};
	const pick = (x: number, y: number) => {
		const c = bitmap.pixels[y * size + x];
		if (c !== undefined) choose(c);
	};
	const ink = tool === 'eraser' || (tool === 'fill' && clear) ? CLEAR : color;
	const current = tool === 'fill' ? ink : color;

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
		setAlt(e.altKey);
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
		<Panel title="Pixel Editor" icon={<PencilIcon />} className={hidden ? 'hidden' : undefined}>
			<div className="grid gap-3 px-3 pt-2 pb-3">
				{/* always one row: 11 buttons, or 8 and a menu on a phone, share what the colors, borders and gaps leave */}
				<div className="@container">
					<div className="flex items-center gap-1 [--tool:clamp(1.5rem,(100cqw_-_6rem)/8,2.25rem)] @min-[27rem]:[--tool:min((100cqw_-_6.5rem)/11,2.25rem)] @min-[33rem]:gap-2 @min-[36rem]:[--tool:2.5rem]">
						<div className="flex items-center gap-1">
							<CurrentColor value={current} onChange={choose} />
							<Recolor bitmap={bitmap} set={set} color={current} onColor={setColor} inks={inks} />
						</div>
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
						<div className="hidden @min-[27rem]:block">
							<Group label="Transform">
								{TRANSFORMS.map(([title, Icon, change]) => (
									<IconButton key={title} title={title} onClick={() => set(change(bitmap))}>
										<Icon />
									</IconButton>
								))}
							</Group>
						</div>
						<TransformMenu bitmap={bitmap} set={set} className="@min-[27rem]:hidden" />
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
				</div>

				<div
					className={cn('relative mx-auto aspect-square w-full max-w-[min(36rem,75svh)] touch-none overflow-hidden rounded-md border cursor-cell select-none', CHECKER)}
					style={tool === 'pick' || (alt && !draft) ? { cursor: DROPPER } : undefined}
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
					{/* until something is drawn; pasting takes a keyboard */}
					{empty && !draft && (
						<div className="pointer-events-none absolute inset-0 grid place-items-center p-4">
							<p className="rounded-lg bg-background/85 px-3 py-2 text-center text-sm text-muted-foreground">
								Draw here, or <span className="pointer-coarse:hidden">paste an image ({PASTE})</span>
								<span className="hidden pointer-coarse:inline">import an image</span>
							</p>
						</div>
					)}
					{hover && (
						<div
							className="pointer-events-none absolute border-2 border-white mix-blend-difference"
							style={{ width: `${100 / size}%`, height: `${100 / size}%`, left: `${(hover[0] * 100) / size}%`, top: `${(hover[1] * 100) / size}%` }}
						/>
					)}
				</div>

				{/* close to the canvas: it's about it */}
				<div className="-mt-2 flex items-center justify-center gap-1.5">
					<Button variant="ghost" size="icon-xs" title="Grid lines" aria-label="Grid lines" aria-pressed={grid} onClick={() => setGrid(!grid)} className={cn('[&_svg]:size-4!', grid ? 'bg-muted dark:bg-input/70' : 'text-muted-foreground')}>
						<Grid3x3Icon />
					</Button>
					<span className="text-sm text-muted-foreground" title={`At most ${MAX_COLORS} colors, counting transparent`}>
						{describeSize(size, inks.length)}
					</span>
				</div>
				{inks.length > 0 && (
					<>
						<div className="flex flex-wrap gap-1.5" role="group" aria-label="Colors in the image, most used first">
							{inks.map(swatch)}
						</div>
						<MoreColors />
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
					<Button variant="outline" size="lg" className={LARGE} disabled={empty} onClick={onPalette} title="Another palette, fewer colors, dithering, brightness">
						<PaletteIcon /> Palette
					</Button>
					<Button variant="outline" size="lg" className={cn(LARGE, 'sm:ml-auto')} onClick={() => file.current!.click()} title={`An image. Or paste (${PASTE}) or drop one anywhere`}>
						<ImageUpIcon /> Import
						<span aria-hidden className="text-xs font-normal text-muted-foreground pointer-coarse:hidden">{PASTE}</span>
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
