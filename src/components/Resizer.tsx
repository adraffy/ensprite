// The drawing at another size, or in other colors: before and after, nothing changes until it's applied.

import { useEffect, useRef } from 'react';
import { CheckIcon, PaletteIcon, ScalingIcon, XIcon } from 'lucide-react';
import { Choice, Option, Slider } from '@/components/Choice';
import { LookOptions, type Preview } from '@/components/LookOptions';
import { BitmapCanvas, CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { type Bitmap, inksOf, SIZES } from '@/lib/bitmap';
import { describe, describeSize, MAX_SIZE, type Sprite } from '@/lib/codec';
import type { Look } from '@/lib/look';
import { cn } from '@/lib/utils';

export type Resize = {
	/** which options are shown */
	mode: 'size' | 'palette';
	size: number;
	/** not counting transparent */
	colors: number;
	how: 'scale' | 'canvas';
	look: Look;
};

export function Resizer({
	bitmap,
	inks,
	value,
	result,
	preview,
	onChange,
	onApply,
	onCancel,
}: {
	/** as it is now */
	bitmap: Bitmap;
	/** how many colors it has, not counting transparent */
	inks: number;
	value: Resize;
	result: Sprite;
	preview: Preview;
	onChange: (value: Resize) => void;
	onApply: () => void;
	onCancel: () => void;
}) {
	const { mode, size, colors, how, look } = value;
	const box = useRef<HTMLDivElement>(null);
	// opened from the grid of costs, on a phone: it's further up
	useEffect(() => {
		// (returns a promise in new browsers, which isn't a cleanup)
		void box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}, []);
	const frame = cn('aspect-square overflow-hidden rounded-md border', CHECKER);
	const caption = 'text-center text-sm text-muted-foreground';
	return (
		<Panel title={mode === 'size' ? 'Resize' : 'Palette'} icon={mode === 'size' ? <ScalingIcon /> : <PaletteIcon />} tone="texts">
			<div ref={box} className="grid scroll-mt-10 gap-4 px-3 pt-2 pb-3">
				<div className="grid grid-cols-2 gap-4">
					<div className="grid content-start gap-2">
						<div className={frame}>
							<BitmapCanvas bitmap={bitmap} className="size-full" />
						</div>
						<div className={caption}>Now: {describeSize(bitmap.size, inksOf(bitmap).length)}</div>
					</div>
					<div className="grid content-start gap-2">
						<div className={frame} data-testid="resized">
							<SpriteImage sprite={result} className="size-full" alt="The result" />
						</div>
						<div className={caption}>After: {describe(result)}</div>
					</div>
				</div>
				{mode === 'palette' ? (
					<LookOptions look={look} colors={colors} most={inks} usual={inks} preview={preview} onChange={(look, colors) => onChange({ ...value, look, colors })} />
				) : (
					<div className="grid gap-2">
						<Option label="Size">
							<Choice label="Size" value={size} options={SIZES.map((n) => [n, String(n)] as const)} onChange={(size) => onChange({ ...value, size })} />
						</Option>
						<Slider label="Any size" value={size} min={1} max={MAX_SIZE} reset={bitmap.size} format={(v) => `${v}px`} onChange={(size) => onChange({ ...value, size })} />
						{inks > 2 && <Slider label="Colors" value={colors} min={2} max={inks} reset={inks} onChange={(colors) => onChange({ ...value, colors })} />}
						<Option label="How">
							<Choice
								label="How to resize"
								value={how}
								options={[
									['scale', 'Scale', 'Stretch or shrink the image'],
									['canvas', 'Canvas', 'Grow or crop around the middle'],
								]}
								onChange={(how) => onChange({ ...value, how })}
							/>
						</Option>
					</div>
				)}
				<div className="flex flex-wrap justify-end gap-2">
					<Button variant="outline" onClick={onCancel}>
						<XIcon /> Cancel
					</Button>
					<Button className="bg-ens-blue text-white hover:bg-ens-blue/85" onClick={onApply}>
						<CheckIcon /> Apply
					</Button>
				</div>
			</div>
		</Panel>
	);
}
