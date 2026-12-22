// What to do to an image's colors: palette, how many, dithering, brightness and so on. For imports and for the drawing.

import { type ReactNode, useMemo, useState } from 'react';
import { Choice, Option, Slider } from '@/components/Choice';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toHex } from '@/lib/bitmap';
import type { Sprite } from '@/lib/codec';
import type { Adjust } from '@/lib/image';
import { type Look, type PaletteChoice, paletteOf } from '@/lib/look';
import { PALETTE_GROUPS, PALETTES } from '@/lib/palettes';
import type { Dither } from '@/lib/quantize';
import { cn } from '@/lib/utils';

const percent = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

/** a palette's colors, side by side */
function Stripes({ colors, className }: { colors: readonly number[]; className?: string }) {
	const stops = colors.map((c, i) => `${toHex(c)} ${(i * 100) / colors.length}% ${((i + 1) * 100) / colors.length}%`);
	return <span className={cn('block h-3 rounded-sm border border-black/20 dark:border-white/20', className)} style={{ background: `linear-gradient(to right, ${stops.join()})` }} />;
}

/** the image with another palette (keep it the same function while nothing else changes) */
export type Preview = (palette: PaletteChoice, colors: number) => Sprite;

/** a palette in the menu: the image in it, and its colors */
function PaletteRow({ palette, name, colors, most, preview }: { palette: PaletteChoice; name: string; colors?: readonly number[]; most: number; preview: Preview }) {
	const sprite = useMemo(() => preview(palette, most), [preview, palette, most]);
	return (
		<span className="flex items-center gap-2.5">
			<span className={cn('block shrink-0 overflow-hidden rounded border', CHECKER)}>
				<SpriteImage sprite={sprite} className="size-10" />
			</span>
			<span className="grid gap-1 text-left leading-tight">
				<span className="font-medium">
					{name}
					{colors && <span className="font-normal text-muted-foreground"> • {colors.length}</span>}
				</span>
				{colors ? <Stripes colors={colors} className="w-36" /> : <span className="text-xs text-muted-foreground">The image's own colors</span>}
			</span>
		</span>
	);
}

export function LookOptions({
	look,
	colors,
	most,
	usual,
	editor,
	preview,
	onChange,
	children,
}: {
	look: Look;
	/** how many to use at most, not counting transparent */
	colors: number;
	/** how many there can be with the image's own colors, and to start with */
	most: number;
	usual: number;
	/** the editor's colors, to offer them as a palette */
	editor?: number[];
	preview: Preview;
	onChange: (look: Look, colors: number) => void;
	/** more options, under the number of colors */
	children?: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const { palette, dither, strength, adjust } = look;
	const set = (patch: Partial<Look>) => onChange({ ...look, ...patch }, colors);
	const listed = (key: PaletteChoice) => (key === 'auto' ? undefined : key === 'editor' ? editor : PALETTES[key].colors);
	const name = (key: PaletteChoice) => (key === 'auto' ? 'Auto' : key === 'editor' ? 'Editor' : PALETTES[key].name);
	const start = (key: PaletteChoice) => paletteOf(key, editor)?.length ?? usual;
	const item = (key: PaletteChoice) => (
		<SelectItem key={key} value={key} textValue={name(key)} className="py-1.5">
			{/* (its text is wanted while it's closed too, the pictures aren't) */}
			{open ? <PaletteRow palette={key} name={name(key)} colors={listed(key)} most={start(key)} preview={preview} /> : name(key)}
		</SelectItem>
	);
	const limit = palette === 'auto' ? most : start(palette);
	const chosen = listed(palette);
	const adjustment = (key: keyof Adjust, label: string) => (
		<Slider label={label} value={adjust[key]} min={-1} max={1} step={0.05} reset={0} format={percent} onChange={(v) => set({ adjust: { ...adjust, [key]: v } })} />
	);
	return (
		<>
			<div className="grid gap-2">
				<Option label="Palette">
					<Select value={palette} onValueChange={(v) => onChange({ ...look, palette: v as PaletteChoice }, start(v as PaletteChoice))} open={open} onOpenChange={setOpen}>
						<SelectTrigger size="sm" className="w-full max-w-72 bg-background" aria-label="Palette">
							<SelectValue>
								<span>{name(palette)}</span>
								{chosen && <Stripes colors={chosen} className="w-28" />}
							</SelectValue>
						</SelectTrigger>
						<SelectContent position="popper" className="max-h-[min(28rem,var(--radix-select-content-available-height))]">
							<SelectGroup>
								{item('auto')}
								{editor && editor.length > 1 && item('editor')}
							</SelectGroup>
							{PALETTE_GROUPS.map(([label, keys]) => (
								<SelectGroup key={label}>
									<SelectLabel>{label}</SelectLabel>
									{keys.map(item)}
								</SelectGroup>
							))}
						</SelectContent>
					</Select>
				</Option>
				<Option label="Dither">
					<Choice<Dither>
						label="Dither"
						value={dither}
						options={[
							['none', 'None'],
							['floyd', 'Floyd', 'Floyd–Steinberg: smooth'],
							['atkinson', 'Atkinson', 'Lighter, more contrast'],
							['bayer', 'Bayer', 'A regular pattern'],
						]}
						onChange={(dither) => set({ dither })}
					/>
				</Option>
			</div>
			<div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
				<div className="grid content-start gap-2">
					{limit > 2 && <Slider label="Colors" value={Math.min(colors, limit)} min={2} max={limit} reset={start(palette)} onChange={(colors) => onChange(look, colors)} />}
					{dither !== 'none' && <Slider label="Strength" value={strength} min={0} max={1} step={0.05} reset={0.8} format={(v) => `${Math.round(v * 100)}%`} onChange={(strength) => set({ strength })} />}
					{children}
				</div>
				<div className="grid content-start gap-2">
					{adjustment('brightness', 'Brightness')}
					{adjustment('contrast', 'Contrast')}
					{adjustment('saturation', 'Saturation')}
				</div>
			</div>
		</>
	);
}
