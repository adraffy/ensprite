# <img src="public/favicon.svg" width="36" alt=""> ENSprite

Pixel art, minted on-chain for free (just gas), to use as an ENS avatar: **https://raffy.xyz/ensprite/**

The ones minted so far are on [OpenSea](https://opensea.io/collection/ensprite).

- **An ERC-721** that stores each sprite in as few bytes as it can, and draws it as an SVG in `tokenURI`. Up to 64×64 in up to 64 colors, with transparency. No owner, no fees, no upgrades.
- **A static website** to draw or import one, see what it costs as you go, mint it (to yourself or someone else), redraw yours, or start from someone else's.

An avatar record that points to a sprite ([ENSIP-12](https://docs.ens.domains/ensip/12)):

```
eip155:1/erc721:0x1960cf641dF7DD9FBb435D64Fbf9864fdf65Ff41/<token id>
```

For apps to show it, the address the name resolves to must own the sprite. Whoever holds it can redraw it, and the avatar changes without touching the name.

| Network | Contract |
|---|---|
| Mainnet | [`0x1960cf641dF7DD9FBb435D64Fbf9864fdf65Ff41`](https://etherscan.io/address/0x1960cf641dF7DD9FBb435D64Fbf9864fdf65Ff41) |
| Sepolia | [`0x887131108152773ec624A95a7719d4ed8C071D90`](https://sepolia.etherscan.io/address/0x887131108152773ec624A95a7719d4ed8C071D90) |

## Website Editor

- **Draw**: pencil, eraser, fill (with transparent too, to remove a background), color picker; recolor: change one color everywhere; flip, rotate, trim to the art; undo and redo.
- **Resize**: see it at another size or in fewer colors, before and after, then apply it.
- **Palette**: change its colors to those of a palette like PICO-8 or Game Boy, or fewer of its own; dither; brightness, contrast and saturation.
- **Import**: paste, drop or upload any image. Crop or trim it, pick a size, and change its colors the same way, with a live preview.
- **Export**: a PNG, an SVG, or a link with the whole drawing in it. What you're drawing is also kept in the browser.
- **Find** any sprite by its id, or by an ENS name whose avatar it is, to edit a copy.
- **Link** to one: [`#1`](https://raffy.xyz/ensprite/#1), `#<name>` for a name's avatar, or `#sepolia/1` on Sepolia. The address is the open sprite's link until you draw on it.
- **Avatar**: make one of your sprites the avatar of your address's primary name, whether its records are on an ENSv1 or an ENSv2 resolver.
- **Costs**: what minting takes, and what other sizes and numbers of colors would (pick one to try it; equal ones are joined), in dollars or ETH. It's worked out in the browser: an RPC is only asked for the gas price, once a minute, and for ETH's price, once an hour.

## Contract

| Function | What it does |
|---|---|
| `mint(to, data)` | a new sprite, for anyone |
| `update(id, data)` | redraw one, only for its owner |
| `tokenURI(id)`, `svgOf(id)` | the metadata with the image in it, and just the image |
| `spriteOf(id)` | the encoded sprite: what to edit or copy |
| `tokensOf(owner, start, count)` | the ones `owner` has among a range of ids |
| `render(data)` | draw an encoded sprite without minting it |

`data` is the encoded sprite: [docs/format.md](docs/format.md) has the format, [`src/lib/codec.ts`](src/lib/codec.ts) makes it.

## Develop

Needs [Bun](https://bun.sh) and [Foundry](https://getfoundry.sh).

```sh
git clone --recursive https://github.com/adraffy/ensprite
cd ensprite
bun install
forge build
bun run chain   # a local chain with the contract and a few sprites
bun run dev     # the website; "Anvil Alice" and "Anvil Bob" are test wallets on that chain
```

```sh
bun run test    # Solidity, TypeScript, and both together on a local chain
bun run lint
bun run build   # → dist/, static, works under any path
```

## All of them, as one image

```sh
bun run index                           # add the sprites minted or redrawn since to data/sprites.sqlite
bun run grid 24x16                      # draw 24 columns and 16 rows of them → images/grid.png
bun run grid 24x16 3 images/grid.jpg    # 3 times as large, as a JPG
bun run grid 16                         # a square: 16x16
```

[`data/sprites.sqlite`](data/sprites.sqlite) has every sprite up to when it was last committed. `index` takes about 10 seconds, or `index sepolia` for the ones there. Each sprite is a row: `chain`, `id`, `owner`, `size`, `colors`, `data` (as the contract stores it) and `png` (a pixel each). To have them as files:

```sh
sqlite3 data/sprites.sqlite "SELECT writefile('images/sprites/' || id || '.png', png) FROM sprites WHERE chain = 1"
```

`grid` shuffles them, uses each drawing once (the first one minted, if others look the same), leaves out plain squares, and puts them so that neighbors differ in colors and shape. A cell is 64 pixels wide times the upscale, whatever the sprite's size; in multiples of 3 all common sizes have square pixels.

| Option | |
|---|---|
| `--seed 7` | the same grid again, eg. larger or as a JPG: it says which seed it used |
| `--background '#101820'` | behind transparent ones. Otherwise a PNG is transparent there, and a JPG white |
| `--flat` | plain squares too |
| `--chain sepolia` | the ones there |

## Deploy

Mainnet and Sepolia are in [`deployments/`](deployments). For another chain:

1. `forge script scripts/Deploy.s.sol --rpc-url <url> --broadcast --verify`.
2. Put the address in `DEPLOYMENTS` in [`src/lib/nft.ts`](src/lib/nft.ts).
3. `bun run build`, and host `dist/` anywhere.

## Cost

Gas to mint your first sprite (17k less after that, and about 41k less to redraw one). Medians of 14 app icons and 12 photos:

| | 2 colors | 4 | 8 | 16 | 32 | 64 |
|---|---|---|---|---|---|---|
| 16×16 icon | 112k | 116k | 121k | 129k | 143k | 169k |
| 32×32 icon | 118k | 122k | 132k | 144k | 165k | 200k |
| 64×64 icon | 125k | 134k | 153k | 174k | 208k | 268k |
| 16×16 photo | 115k | 123k | 133k | 145k | 163k | 191k |
| 32×32 photo | 123k | 147k | 176k | 212k | 250k | 303k |
| 64×64 photo | 141k | 194k | 281k | 385k | 497k | 644k |

The more a pixel is like its neighbors, the less it costs, so flat colors are cheap and dithering isn't.

## Contributing

[AGENTS.md](AGENTS.md) has the layout and the rules, for people and coding agents.

## License

[MIT](LICENSE)
