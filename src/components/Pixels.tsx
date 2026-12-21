// Images: the bitmap being edited (a canvas), and a sprite as the contract draws it.

import { useEffect, useMemo, useRef } from 'react';
import { type Bitmap, toRGBA } from '@/lib/bitmap';
import type { Sprite } from '@/lib/codec';
import { toDataURL } from '@/lib/svg';
import { cn } from '@/lib/utils';

/** what shows through transparent pixels */
export const CHECKER = 'bg-[repeating-conic-gradient(#fff_0_25%,#ddd_0_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#2a2a2a_0_25%,#1a1a1a_0_50%)]';

/** sharp at any CSS size */
export function BitmapCanvas({ bitmap, className }: { bitmap: Bitmap; className?: string }) {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		ref.current!.getContext('2d')!.putImageData(new ImageData(toRGBA(bitmap), bitmap.size, bitmap.size), 0, 0);
	}, [bitmap]);
	return <canvas ref={ref} width={bitmap.size} height={bitmap.size} className={cn('[image-rendering:pixelated]', className)} />;
}

export function SpriteImage({ sprite, className, alt = '' }: { sprite: Sprite; className?: string; alt?: string }) {
	const src = useMemo(() => toDataURL(sprite), [sprite]);
	return <img src={src} alt={alt} className={className} draggable={false} />;
}
