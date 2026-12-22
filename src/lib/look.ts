// What's done to an image's colors, imported or drawn: another palette, dithering, brightness and so on.

import { toRGB } from './bitmap';
import type { Adjust } from './image';
import { PALETTES, type PaletteKey } from './palettes';
import type { Dither, RGB } from './quantize';

/** `auto`: the image's own colors; `editor`: those in the editor, for an import */
export type PaletteChoice = 'auto' | 'editor' | PaletteKey;

export type Look = { palette: PaletteChoice; dither: Dither; /** of the dithering, 0..1 */ strength: number; adjust: Adjust };

export const UNADJUSTED: Adjust = { brightness: 0, contrast: 0, saturation: 0 };
export const PLAIN: Look = { palette: 'auto', dither: 'none', strength: 0.8, adjust: UNADJUSTED };

/** the colors to use, undefined: any */
export function paletteOf(choice: PaletteChoice, editor: readonly number[] = []): RGB[] | undefined {
	return choice === 'auto' ? undefined : (choice === 'editor' ? editor : PALETTES[choice].colors).map(toRGB);
}
