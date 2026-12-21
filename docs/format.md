# The sprite format

What `mint` and `update` take and `spriteOf` returns. [`src/lib/codec.ts`](../src/lib/codec.ts) encodes and decodes it, [`contracts/SpriteCodec.sol`](../contracts/SpriteCodec.sol) decodes it.

| bytes | what |
|---|---|
| 0 | bit 7: has transparency; bit 6: 0; bits 0–5: size − 1 (a sprite is `size` × `size`, 1 to 64) |
| 1 | `n`: how many colors, not counting transparent. With transparent, 1 to 64 |
| 2 … 2 + 3n | the colors, RGB |
| the rest | the pixels, range coded. Past the end the stream is all zeros, so trailing zeros are left out |

Colors are numbered from 0; with transparency, transparent is color 0 and the others follow. Any bytes after a valid header decode to _some_ sprite, so there's nothing else to check.

## Pixels

Row by row, left to right. For each pixel, `left`, `up`, `corner` (above left) and `right` (above right) are the neighbors' colors, or −1 outside of the image. Colors get ruled out as questions are answered no, and a question with only one color left isn't asked.

1. If there's a `left`: is it `left`? A bit, in context `c`.
2. `second` is `up`, or `right` when `up` = `left`. If it exists and isn't `left`: is it `second`? A bit, in context `16 + c`.
3. Else: which of the colors not ruled out, in order? A pick among equally likely choices.

`c` = (left = up) + 2 (corner = left) + 4 (corner = up) + 8 (right = up)

## Bits and picks

A range decoder: `code` starts as the stream's first 8 bytes (big endian), `range` as 2⁶⁴.

- **A bit**: each context has a probability of 1, `p` (of 65536, starts at 32768), and a divisor, `d` (starts at 3). `bound = (range >> 16) * p`. If `code < bound` it's a 1: `range = bound`, `p += (65536 − p) * 2 / d`. Else it's a 0: `code −= bound`, `range −= bound`, `p −= p * 2 / d`. Then `d += 2`, up to 63. Divisions round down.
- **A pick among n**: `range = range / n`, `choice = min(code / range, n − 1)`, `code −= choice * range`.
- After either, if `range < 2³²`: `range <<= 32` and `code = code << 32 | the next 4 bytes`.

## Why not PNG, GIF or DEFLATE?

They have to be decoded on-chain (an SVG can hold a PNG, but browsers blur it when it's enlarged), and a stored byte costs about 217 gas. On real icons and photos this was 25–60% smaller than DEFLATE for typical pixel art. DEFLATE wins on regular patterns, eg. Bayer dithering.

## Limits

An RPC draws the image, for whoever reads `tokenURI`. ENS's metadata service gives that 10M gas, so that's the limit: a 64×64 of pure noise in 64 colors takes 9.7M (a test holds it under), a typical icon 3 to 5M. 128×128 took up to 40M.
