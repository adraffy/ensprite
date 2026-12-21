// Which square of the source image to use: drag it, its corners, or scroll to zoom. The view is a square around the whole
// image, so the crop can take in more than a narrow image has (transparent there).

import { type PointerEvent, useEffect, useRef } from 'react';
import { CHECKER } from '@/components/Pixels';
import { clampCrop, type Crop, fitCrop, type Source, zoomCrop } from '@/lib/image';
import { cn } from '@/lib/utils';

const CORNERS = [
	[0, 0, 'cursor-nwse-resize'],
	[1, 0, 'cursor-nesw-resize'],
	[0, 1, 'cursor-nesw-resize'],
	[1, 1, 'cursor-nwse-resize'],
] as const;

export function Cropper({ source, crop, onChange }: { source: Source; crop: Crop; onChange: (crop: Crop) => void }) {
	const box = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const drag = useRef<{ x: number; y: number; crop: Crop; corner?: readonly [number, number] } | undefined>(undefined);
	const view = fitCrop(source);
	const percent = (v: number) => `${(v / view.size) * 100}%`;

	useEffect(() => {
		const { width, height, rgba } = source;
		canvas.current!.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
	}, [source]);

	// (React's onWheel can't stop the page from scrolling)
	useEffect(() => {
		const el = box.current!;
		const onWheel = (e: WheelEvent) => {
			e.preventDefault();
			onChange(zoomCrop(source, crop, crop.size * Math.exp(e.deltaY / 500)));
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	}, [source, crop, onChange]);

	const start = (e: PointerEvent, corner?: readonly [number, number]) => {
		e.stopPropagation();
		box.current!.setPointerCapture(e.pointerId);
		drag.current = { x: e.clientX, y: e.clientY, crop, corner };
	};
	const move = (e: PointerEvent) => {
		if (!drag.current) return;
		const { crop: from, corner } = drag.current;
		const k = view.size / box.current!.clientWidth;
		const dx = (e.clientX - drag.current.x) * k;
		const dy = (e.clientY - drag.current.y) * k;
		if (!corner) return onChange(clampCrop(source, { ...from, x: from.x + dx, y: from.y + dy }));
		// the opposite corner stays
		const [cx, cy] = corner;
		const room = Math.min(cx ? view.x + view.size - from.x : from.x + from.size - view.x, cy ? view.y + view.size - from.y : from.y + from.size - view.y);
		const size = Math.max(4, Math.min(room, from.size + ((cx ? dx : -dx) + (cy ? dy : -dy)) / 2));
		onChange(clampCrop(source, { x: cx ? from.x : from.x + from.size - size, y: cy ? from.y : from.y + from.size - size, size }));
	};

	return (
		<div
			ref={box}
			className={cn('relative aspect-square w-full touch-none overflow-hidden rounded-md border select-none', CHECKER)}
			onPointerMove={move}
			onPointerUp={() => (drag.current = undefined)}
			onPointerCancel={() => (drag.current = undefined)}
			data-testid="cropper"
		>
			<canvas
				ref={canvas}
				width={source.width}
				height={source.height}
				className="absolute"
				style={{ left: percent(-view.x), top: percent(-view.y), width: percent(source.width), height: percent(source.height) }}
			/>
			<div
				className="absolute cursor-move border-2 border-white shadow-[0_0_0_1px_#000,0_0_0_9999px_rgb(0_0_0/0.55)]"
				style={{ left: percent(crop.x - view.x), top: percent(crop.y - view.y), width: percent(crop.size), height: percent(crop.size) }}
				onPointerDown={(e) => start(e)}
			>
				{CORNERS.map(([cx, cy, cursor]) => (
					<div
						key={`${cx}${cy}`}
						className={cn('absolute size-4 border-2 border-black bg-white', cursor)}
						style={{ left: cx ? undefined : -2, right: cx ? -2 : undefined, top: cy ? undefined : -2, bottom: cy ? -2 : undefined }}
						onPointerDown={(e) => start(e, [cx, cy])}
					/>
				))}
			</div>
		</div>
	);
}
