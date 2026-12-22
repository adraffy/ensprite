# AGENTS.md

Guidance for coding agents working on this repo.

## What this is

**ENSprite**: an ERC-721 of pixel art stored and drawn on-chain, made to be ENS avatars, and a static website to draw, import and mint them. See [README.md](README.md).

One package, no workspaces: the website, the contract's tests and the scripts share `src/lib` (the codec above all).

| path | what |
|---|---|
| `contracts/ENSprite.sol` | the token: mint, update, `tokenURI`, `tokensOf` |
| `contracts/SpriteCodec.sol` | decodes a sprite and draws it as an SVG |
| `contracts/FastBase64.sol` | base64, 24 bytes at a time |
| `src/lib/codec.ts` | the same format in TypeScript: encode, decode, `encodedLength` (fast, for estimates) |
| `src/lib/svg.ts` | the same SVG in TypeScript, for previews and thumbnails |
| `src/lib/quantize.ts` | palette reduction and dithering, in OKLab |
| `src/lib/bitmap.ts` | the editor's image and what can be done to it |
| `src/lib/image.ts` | an imported image: cropping, trimming, sampling, adjusting |
| `src/lib/look.ts`, `palettes.ts` | what's done to an image's colors, imported or drawn |
| `src/lib/share.ts` | a drawing in a link, and as a PNG |
| `src/lib/gas.ts` | what minting costs, without an RPC |
| `src/lib/regions.ts` | joins equal neighbors in the grid of prices |
| `src/lib/nft.ts` | chains, the contract's address on each (`DEPLOYMENTS`, as in `deployments/`), reads and writes |
| `src/lib/primary.ts` | the address's primary name, the resolver with its records (through ENSv2's `ICompositeResolver`s), and setting its avatar (`setText` by node on v1, by name on v2) |
| `src/components/` | `Editor` + `ExportMenu`, `Resizer` (size or palette), `Importer` + `Cropper`, `LookOptions` (for both), `Mint`, `Prices`, `Tokens` |
| `src/dev/wallet.ts` | test wallets on the local chain, only in `bun run dev` |
| `scripts/` | `chain.ts` (local chain), `fixtures.ts` (what the tests compare), `logo.ts` (`public/favicon.svg`), `indexer.ts` (every sprite into `data/sprites.sqlite`, which is committed), `grid.ts` (many as one image, in `images/`, which isn't), `png.ts`, `Deploy.s.sol` |
| `test/` | `sol/` in Solidity, the rest in TypeScript; `e2e.test.ts` holds both to the same output |

## Rules

- **Bun only**: `bun run dev`, `bun run chain`, `bun run test`, `bun run lint`, `bun run build`. Before finishing a change all of the last three must be clean, and check it in the browser.
- **The format is in three places**: `codec.ts`, `SpriteCodec.sol` and `docs/format.md`. Change them together, then `bun run fixtures`. The same goes for the SVG: `svg.ts` and `SpriteCodec.toSVG` return the same characters. Tests hold both.
- **Any sprite must draw in under 10M gas** (ENS's metadata service's limit; `test_gas_tokenURI`). Decoding is most of it.
- **Draw rectangles, not lines**: Chrome draws lines thinner than a screen pixel see-through, so a 64×64 as a small avatar would be too. And every path ends in `M0 0h1`, which draws nothing: without it a path of one rectangle leaves thin gaps to its neighbors at some sizes (Chrome draws those another way). To check a change, put sprites without red on a red page, at many sizes: red inside of one is a gap.
- **The contract is deployed** (`deployments/`, mainnet and Sepolia) and can't change: no owner, no upgrades. So neither can the format or the SVG: `codec.ts` and `svg.ts` must keep doing what it does.
- **RPCs are for reading the chain**, not for estimates or previews: those are worked out in the browser. The gas price is asked for once a minute, ETH's in dollars once an hour (`useFees.ts`).
- `src/lib/{theme,wallets,useWalletConnection,useLog,tx,clipboard}.ts` and `src/components/{Row,tones,WalletBox,LogView,CopyButton,ThemeToggle,Address}` come from the ens-resolver repo, as does the look. Every color needs light and dark.
- After changing the drawing, run `bun scripts/logo.ts` too.
- Small, descriptive commits. Only commit, push or deploy when asked.
