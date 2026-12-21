// An image → pixel art: crop it, pick a size, reduce its colors, dither; the result follows every change.

import { type ReactNode, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CropIcon, ImageUpIcon, PencilIcon, XIcon } from 'lucide-react';
import { Choice, Slider } from '@/components/Choice';
import { Cropper } from '@/components/Cropper';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { type Bitmap, CLEAR, colorsOf, fromHex, fromSprite, SIZES, toHex, toRGB } from '@/lib/bitmap';
import { MAX_COLORS, type Sprite } from '@/lib/codec';
import { type Adjust, adjust, centerCrop, type Crop, fitCrop, sample, type Sampling, type Source, trimSource, zoomCrop } from '@/lib/image';
import { PALETTES } from '@/lib/palettes';
import { type Dither, quantize } from '@/lib/quantize';
import { cn } from '@/lib/utils';

type PaletteKey = 'auto' | 'editor' | keyof typeof PALETTES;

const UNADJUSTED: Adjust = { brightness: 0, contrast: 0, saturation: 0 };
const percent = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

/** a setting, beside its label (lined up with the sliders) */
function Option({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<div className="flex flex-wrap items-center gap-2">{children}</div>
		</div>
	);
}

/** makes the sprite at a size and number of colors, for the price table */
export type Make = (size: number, colors: number) => Sprite;

export function Importer({
	source: original,
	current,
	size,
	colors,
	onSize,
	onColors,
	onMake,
	onDone,
	onCancel,
}: {
	source: Source;
	/** what's in the editor: its colors can be the palette */
	current: Bitmap;
	size: number;
	colors: number;
	onSize: (size: number) => void;
	onColors: (colors: number) => void;
	onMake: (make: Make) => void;
	onDone: (bitmap: Bitmap) => void;
	onCancel: () => void;
}) {
	/** the image, or just its art (Trim) */
	const [source, setSource] = useState(original);
	const [crop, setCrop] = useState<Crop>(() => centerCrop(source));
	const use = (source: Source, crop: (source: Source) => Crop) => {
		setSource(source);
		setCrop(crop(source));
	};
	const [sampling, setSampling] = useState<Sampling>('average');
	const [dither, setDither] = useState<Dither>('none');
	const [strength, setStrength] = useState(0.8);
	const [paletteKey, setPaletteKey] = useState<PaletteKey>('auto');
	const [background, setBackground] = useState(CLEAR);
	const [adjusted, setAdjusted] = useState(UNADJUSTED);

	const make = useMemo<Make>(() => {
		const palette =
			paletteKey === 'auto' ? undefined : (paletteKey === 'editor' ? colorsOf(current).filter((c) => c !== CLEAR) : PALETTES[paletteKey].colors).map(toRGB);
		return (size, colors) => {
			const rgba = adjust(sample(source, crop, size, sampling), adjusted);
			if (background !== CLEAR) {
				const under = toRGB(background);
				for (let i = 0; i < rgba.length; i += 4) {
					const a = rgba[i + 3] / 255;
					for (let j = 0; j < 3; j++) rgba[i + j] = rgba[i + j] * a + under[j] * (1 - a);
					rgba[i + 3] = 255;
				}
			}
			return quantize(rgba, size, { colors, dither, strength, alphaCutoff: 128, palette });
		};
	}, [source, crop, sampling, dither, strength, paletteKey, background, adjusted, current]);
	// dragging stays smooth: the result may lag a frame behind
	const slow = useDeferredValue(make);
	const sprite = useMemo(() => slow(size, colors), [slow, size, colors]);
	useEffect(() => onMake(slow), [slow, onMake]);

	const editorColors = colorsOf(current).filter((c) => c !== CLEAR).length;
	const adjustment = (key: keyof Adjust, label: string) => (
		<Slider label={label} value={adjusted[key]} min={-1} max={1} step={0.05} reset={0} format={percent} onChange={(v) => setAdjusted({ ...adjusted, [key]: v })} />
	);

	return (
		<Panel title="Import" icon={<ImageUpIcon />} tone="texts">
			<div className="grid gap-4 px-3 pt-2 pb-3">
				<div className="grid gap-4 sm:grid-cols-2">
					<div className="grid content-start gap-2">
						<Cropper source={source} crop={crop} onChange={setCrop} />
						<div className="flex flex-wrap items-center gap-2">
							<Button variant="outline" size="xs" onClick={() => use(original, centerCrop)} title="The biggest square in the middle">
								<CropIcon /> Fill
							</Button>
							<Button variant="outline" size="xs" onClick={() => use(original, fitCrop)} title="All of the image, with transparent edges if it isn't square">
								Fit
							</Button>
							<Button variant="outline" size="xs" onClick={() => use(trimSource(original), fitCrop)} title="Just the art, without the space around it, centered">
								Trim
							</Button>
							<input
								type="range"
								aria-label="Zoom"
								className="min-w-24 flex-1 accent-blue-600 dark:accent-ens-blue"
								min={0}
								max={1}
								step={0.01}
								value={1 - Math.log(crop.size / 4) / Math.log(fitCrop(source).size / 4 || 2)}
								onChange={(e) => setCrop(zoomCrop(source, crop, 4 * (fitCrop(source).size / 4) ** (1 - Number(e.target.value))))}
							/>
							<span className="font-mono text-xs text-muted-foreground">{crop.size}px</span>
						</div>
					</div>
					<div className="grid content-start gap-2">
						<div className={cn('aspect-square overflow-hidden rounded-md border', CHECKER)} data-testid="result">
							<SpriteImage sprite={sprite} className="size-full" alt="The result" />
						</div>
						<div className="flex h-6 items-center justify-center gap-2 text-sm text-muted-foreground">
							{size}×{size}, {sprite.palette.length} color{sprite.palette.length === 1 ? '' : 's'}
						</div>
					</div>
				</div>

				<div className="grid gap-2">
					<Option label="Size">
						<Choice label="Size" value={size} options={SIZES.map((n) => [n, String(n)] as const)} onChange={onSize} />
					</Option>
					<Option label="Palette">
						<Choice<PaletteKey>
							label="Palette"
							value={paletteKey}
							options={[
								['auto', 'Auto', "The image's own colors"],
								...(editorColors > 1 ? [['editor', 'Editor', 'The colors in the editor'] as const] : []),
								...Object.entries(PALETTES).map(([k, p]) => [k as PaletteKey, p.name] as const),
							]}
							onChange={setPaletteKey}
						/>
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
							onChange={setDither}
						/>
					</Option>
				</div>
				<div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
					<div className="grid content-start gap-2">
						{paletteKey === 'auto' && <Slider label="Colors" value={colors} min={2} max={MAX_COLORS} reset={16} onChange={onColors} />}
						{dither !== 'none' && <Slider label="Strength" value={strength} min={0} max={1} step={0.05} reset={0.8} format={(v) => `${Math.round(v * 100)}%`} onChange={setStrength} />}
						<Option label="Shrink">
							<Choice<Sampling>
								label="Shrink"
								value={sampling}
								options={[
									['average', 'Smooth', 'Each pixel is the average of its area: for photos'],
									['nearest', 'Exact', 'Each pixel is one of the image’s: for enlarged pixel art'],
								]}
								onChange={setSampling}
							/>
						</Option>
						<Option label="Background">
							<Choice
								label="Background"
								value={background === CLEAR ? 'clear' : 'color'}
								options={[
									['clear', 'Clear', 'Transparent'],
									['color', 'Color'],
								]}
								onChange={(v) => setBackground(v === 'clear' ? CLEAR : 0xffffff)}
							/>
							{background !== CLEAR && (
								<input type="color" aria-label="Background color" value={toHex(background)} onChange={(e) => setBackground(fromHex(e.target.value))} className="h-7 w-10 rounded border bg-transparent" />
							)}
						</Option>
					</div>
					<div className="grid content-start gap-2">
						{adjustment('brightness', 'Brightness')}
						{adjustment('contrast', 'Contrast')}
						{adjustment('saturation', 'Saturation')}
					</div>
				</div>

				<div className="flex flex-wrap justify-end gap-2">
					<Button variant="outline" onClick={onCancel}>
						<XIcon /> Cancel
					</Button>
					<Button className="bg-ens-blue text-white hover:bg-ens-blue/85" onClick={() => onDone(fromSprite(sprite))}>
						<PencilIcon /> Edit
					</Button>
				</div>
			</div>
		</Panel>
	);
}
