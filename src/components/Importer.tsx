// An image → pixel art: crop it, pick a size, reduce its colors, dither; the result follows every change.

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CropIcon, ImageUpIcon, PencilIcon, XIcon } from 'lucide-react';
import { Choice, Option } from '@/components/Choice';
import { Cropper } from '@/components/Cropper';
import { LookOptions } from '@/components/LookOptions';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { type Bitmap, CLEAR, fromHex, fromSprite, inksOf, SIZES, toHex, toRGB } from '@/lib/bitmap';
import { describe, MAX_COLORS, type Sprite } from '@/lib/codec';
import { adjust, centerCrop, type Crop, fitCrop, sample, type Sampling, type Source, trimSource, zoomCrop } from '@/lib/image';
import { type Look, type PaletteChoice, paletteOf, PLAIN } from '@/lib/look';
import { quantize } from '@/lib/quantize';
import { cn } from '@/lib/utils';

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
	const [look, setLook] = useState(PLAIN);
	const [background, setBackground] = useState(CLEAR);
	const inks = useMemo(() => inksOf(current), [current]);

	const makeWith = useCallback(({ palette: choice, dither, strength, adjust: adjusted }: Look): Make => {
		const palette = paletteOf(choice, inks);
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
	}, [source, crop, sampling, background, inks]);
	const make = useMemo(() => makeWith(look), [makeWith, look]);
	const preview = useCallback((palette: PaletteChoice, colors: number) => makeWith({ ...look, palette })(size, colors), [makeWith, look, size]);
	// dragging stays smooth: the result may lag a frame behind
	const slow = useDeferredValue(make);
	const sprite = useMemo(() => slow(size, colors), [slow, size, colors]);
	useEffect(() => onMake(slow), [slow, onMake]);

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
							{describe(sprite)}
						</div>
					</div>
				</div>

				<div className="grid gap-2">
					<Option label="Size">
						<Choice label="Size" value={size} options={SIZES.map((n) => [n, String(n)] as const)} onChange={onSize} />
					</Option>
				</div>
				<LookOptions
					look={look}
					colors={colors}
					most={MAX_COLORS}
					usual={16}
					editor={inks}
					preview={preview}
					onChange={(look, colors) => {
						setLook(look);
						onColors(colors);
					}}
				>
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
				</LookOptions>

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
