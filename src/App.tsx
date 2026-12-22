import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address, EIP1193Provider } from 'viem';
import { mainnet } from 'viem/chains';
import { FileCodeIcon } from 'lucide-react';
import { Choice } from '@/components/Choice';
import { Editor } from '@/components/Editor';
import { GitHubIcon } from '@/components/GitHubIcon';
import { Importer, type Make } from '@/components/Importer';
import { LogView } from '@/components/LogView';
import { Mint } from '@/components/Mint';
import { OpenSeaIcon } from '@/components/OpenSeaIcon';
import { Prices } from '@/components/Prices';
import { type Resize, Resizer } from '@/components/Resizer';
import { ThemeToggle } from '@/components/ThemeToggle';
import { FindToken, OwnedTokens } from '@/components/Tokens';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WalletBox } from '@/components/WalletBox';
import { type Bitmap, CLEAR, fromSprite, resizeCanvas, sameDrawing, scale, toRGBA, toSprite } from '@/lib/bitmap';
import { MAX_COLORS, MAX_SIZE, type Sprite } from '@/lib/codec';
import { adjust, loadImage, type Source } from '@/lib/image';
import { type Look, type PaletteChoice, paletteOf, PLAIN, UNADJUSTED } from '@/lib/look';
import { avatarString, CHAINS, contractOn, explorerURL, findToken, linkTo, OPENSEA_URL, parseLink, publicClient, resolveRecipient, type Token, writeSprite } from '@/lib/nft';
import { writeAvatar } from '@/lib/primary';
import { quantize } from '@/lib/quantize';
import { drawingIn } from '@/lib/share';
import { errorMessage, switchChain } from '@/lib/tx';
import { useEditor } from '@/lib/useEditor';
import { type CostUnit, useFees } from '@/lib/useFees';
import { useLog } from '@/lib/useLog';
import { useOwned } from '@/lib/useOwned';
import { usePrimary } from '@/lib/usePrimary';
import { useSaved } from '@/lib/useSaved';
import { useWalletConnection } from '@/lib/useWalletConnection';

/** the drawing at another size, in fewer or other colors */
function reduce(bitmap: Bitmap, how: Resize['how'], look: Look): Make {
	const palette = paletteOf(look.palette);
	return (size, colors) => {
		const scaled = size === bitmap.size ? bitmap : (how === 'scale' ? scale : resizeCanvas)(bitmap, size);
		const exact = look.palette === 'auto' && look.adjust === UNADJUSTED ? toSprite(scaled) : undefined;
		if (exact && exact.palette.filter(Boolean).length <= colors) return exact;
		return quantize(adjust(Float32Array.from(toRGBA(scaled)), look.adjust), size, { colors, dither: look.dither, strength: look.strength, alphaCutoff: 128, palette });
	};
}

export function App() {
	const [saved, save] = useSaved();
	const chain = CHAINS.find((c) => c.id === saved.chainId) ?? CHAINS[0];
	const contract = contractOn(chain.id);
	const client = useMemo(() => publicClient(chain), [chain]);
	const explorer = explorerURL(chain.id);

	const log = useLog();
	const { add } = log;
	const fail = useCallback((err: unknown) => add({ kind: 'error', text: errorMessage(err) }), [add]);
	const wallet = useWalletConnection(saved, save, fail);
	const { account } = wallet;
	const owned = useOwned(client, contract, account);
	const fees = useFees(chain);
	const unit = saved.costs === 'eth' ? 'eth' : 'usd';
	const [busy, setBusy] = useState(false);
	/** busy with the avatar of the account's name */
	const [setting, setSetting] = useState(false);

	const editor = useEditor();
	const { bitmap, set } = editor;
	/** which sprite the editor's was opened from, as it was; updated only if it's yours */
	const [opened, setOpened] = useState<{ chainId: number; id: bigint; sprite: Sprite }>();
	const target = opened?.chainId === chain.id && owned.tokens?.some((t) => t.id === opened.id) ? opened.id : undefined;
	const named = usePrimary(client, account, target !== undefined && !!chain.contracts?.ensUniversalResolver);
	/** a link to open, until it is or you draw something */
	const [link, setLink] = useState(() => (location.hash.length > 1 ? { hash: location.hash, from: bitmap } : undefined));
	const pending = link?.from === bitmap ? link : undefined;

	/** trying the drawing at another size, or in other colors */
	const [resizing, setResizing] = useState<Resize>();

	// ---- importing an image
	const [source, setSource] = useState<Source>();
	const [importSize, setImportSize] = useState(32);
	const [importColors, setImportColors] = useState(16);
	const [importMake, setImportMake] = useState<{ make: Make }>();
	const onMake = useCallback((make: Make) => setImportMake({ make }), []);

	const importFile = useCallback(
		async (file: File) => {
			try {
				const source = await loadImage(file, file.name || 'the image');
				// already pixel art: as it is
				const exact = source.width === source.height && source.width <= MAX_SIZE;
				setImportSize(exact ? source.width : 32);
				setImportColors(exact ? MAX_COLORS : 16);
				setImportMake(undefined);
				setSource(source);
				setResizing(undefined);
				// a new image: a new sprite, unless you pick one to save over
				setOpened(undefined);
				setLink(undefined);
			} catch (err) {
				fail(err);
			}
		},
		[fail],
	);
	useEffect(() => {
		const image = (data: DataTransfer | null) => [...(data?.files ?? [])].find((f) => f.type.startsWith('image/'));
		const onPaste = (e: ClipboardEvent) => {
			const file = image(e.clipboardData);
			if (!file) return;
			e.preventDefault();
			void importFile(file);
		};
		const onDragOver = (e: DragEvent) => e.preventDefault();
		const onDrop = (e: DragEvent) => {
			e.preventDefault();
			const file = image(e.dataTransfer);
			if (file) void importFile(file);
		};
		window.addEventListener('paste', onPaste);
		window.addEventListener('dragover', onDragOver);
		window.addEventListener('drop', onDrop);
		return () => {
			window.removeEventListener('paste', onPaste);
			window.removeEventListener('dragover', onDragOver);
			window.removeEventListener('drop', onDrop);
		};
	}, [importFile]);

	// ---- what would be minted
	const { how, look } = resizing ?? { how: 'scale', look: PLAIN };
	const editorMake = useMemo(() => reduce(bitmap, how, look), [bitmap, how, look]);
	const make = source ? (importMake?.make ?? editorMake) : editorMake;
	const drawn = useMemo(() => toSprite(bitmap), [bitmap]);
	const importing = useMemo(() => (source && importMake ? importMake.make(importSize, importColors) : undefined), [source, importMake, importSize, importColors]);
	/** the drawing's colors, not counting transparent */
	const inks = drawn?.palette.filter(Boolean).length ?? MAX_COLORS;
	const unchanged: Resize = { mode: 'size', size: bitmap.size, colors: inks, how: 'scale', look: PLAIN };
	const shownSize = resizing?.size ?? bitmap.size;
	const preview = useCallback((palette: PaletteChoice, colors: number) => reduce(bitmap, how, { ...look, palette })(shownSize, colors), [bitmap, how, look, shownSize]);
	const resized = useMemo(() => resizing && editorMake(resizing.size, resizing.colors), [resizing, editorMake]);
	const sprite = source ? importing : (resized ?? drawn);
	const done = useCallback(() => {
		setSource(undefined);
		setResizing(undefined);
	}, []);
	const empty = !source && bitmap.pixels.every((c) => c === CLEAR);
	const action = target !== undefined ? 'update' : owned.tokens?.length ? 'mint' : 'first';

	const open = useCallback(
		({ id, sprite }: Token, chainId: number) => {
			done();
			set(fromSprite(sprite));
			setOpened({ chainId, id, sprite });
			setLink(undefined);
		},
		[done, set],
	);

	// ---- links: `#1` opens that sprite, `#nick.eth` the one that is that name's avatar, `#sepolia/1` the same on another chain,
	// `#draw/…` the drawing that is in it
	useEffect(() => {
		const onHash = () => setLink(location.hash.length > 1 ? { hash: location.hash, from: bitmap } : undefined);
		window.addEventListener('hashchange', onHash);
		return () => window.removeEventListener('hashchange', onHash);
	}, [bitmap]);
	useEffect(() => {
		if (!pending || busy) return;
		let finished = false;
		const say = (kind: 'info' | 'ok' | 'error', text: string, address?: Address) => add({ id: 'link', kind, text, address });
		void (async () => {
			try {
				const drawing = drawingIn(pending.hash);
				if (drawing) {
					finished = true;
					done();
					set(fromSprite(drawing));
					setOpened(undefined);
					setLink(undefined);
					return say('ok', 'Opened the drawing in the link');
				}
				const { chain, text } = parseLink(pending.hash);
				say('info', `Opening ${text} on ${chain.name}…`);
				const token = await findToken(publicClient(chain), contractOn(chain.id)!, text);
				if (finished) return;
				save({ chainId: chain.id });
				open(token, chain.id);
				say('ok', `Opened ENSprite #${token.id} on ${chain.name}, owned by`, token.owner);
			} catch (err) {
				if (!finished) say('error', errorMessage(err));
			}
			finished = true;
		})();
		return () => {
			if (!finished) say('info', 'The link was not opened');
			finished = true;
		};
	}, [pending, busy, add, save, open, done, set]);
	/** the open sprite's own link, while it's as it was: once it's drawn on, a reload mustn't open it again */
	const address = useMemo(
		() => (!source && opened?.chainId === chain.id && drawn && sameDrawing(opened.sprite, drawn) ? linkTo(chain.id, opened.id) : ''),
		[source, opened, chain, drawn],
	);
	useEffect(() => {
		if (!pending && location.hash !== address) history.replaceState(null, '', address || location.pathname + location.search);
	}, [pending, address]);

	const onChain = async (provider: EIP1193Provider) => {
		if (Number(await provider.request({ method: 'eth_chainId' })) !== chain.id) await switchChain(provider, chain, add);
	};

	const setAvatar = async (id: bigint) => {
		const provider = wallet.wallet?.provider;
		const { primary } = named;
		if (!provider || !account || !contract || !primary || busy) return;
		setBusy(true);
		setSetting(true);
		log.reset();
		try {
			await onChain(provider);
			// (in the log, to put it back)
			add({ kind: 'info', text: primary.avatar ? `${primary.name}'s avatar was ${primary.avatar.length > 500 ? `${primary.avatar.slice(0, 500)}…` : primary.avatar}` : `${primary.name} had no avatar` });
			await writeAvatar(
				{ client, provider, account },
				primary,
				avatarString(chain.id, contract, id),
				() => add({ kind: 'info', text: 'setText(): confirm in the wallet…' }),
				(tx) => add({ kind: 'info', text: 'Sent, waiting for it to be included…', tx }),
			);
			add({ kind: 'ok', text: `${primary.name}'s avatar is now ENSprite #${id}` });
		} catch (err) {
			fail(err);
		} finally {
			named.refresh();
			setSetting(false);
			setBusy(false);
		}
	};

	const write = async (to: string) => {
		const provider = wallet.wallet?.provider;
		if (!provider || !account || !contract || !sprite || busy) return;
		setBusy(true);
		log.reset();
		try {
			let recipient: Address = account;
			if (target === undefined && to) {
				recipient = await resolveRecipient(to);
				if (recipient !== to) add({ kind: 'info', text: `${to} is`, address: recipient });
			}
			await onChain(provider);
			add({ kind: 'info', text: `${target === undefined ? 'mint()' : 'update()'}: confirm in the wallet…` });
			const id = await writeSprite({ client, address: contract, provider, account }, sprite, target === undefined ? { to: recipient } : { id: target }, (tx) =>
				add({ kind: 'info', text: 'Sent, waiting for it to be included…', tx }),
			);
			add({ kind: 'ok', text: target === undefined ? `Minted ENSprite #${id}${recipient === account ? '' : ' to'}` : `Updated ENSprite #${id}`, address: recipient === account ? undefined : recipient });
			// (what was tried is now what's drawn)
			if (sprite !== drawn) set(fromSprite(sprite));
			done();
			setOpened({ chainId: chain.id, id, sprite });
			owned.refresh();
		} catch (err) {
			fail(err);
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-4 p-4 pb-2 sm:p-8 sm:pb-3">
			<header className="flex flex-wrap items-end justify-between gap-x-2 gap-y-3 md:gap-x-4">
				<div className="flex items-center gap-x-2 md:gap-x-3">
					<h1 className="flex items-center gap-2.5 text-3xl font-bold tracking-tight sm:text-4xl">
						<img src="./favicon.svg" alt="" className="size-9 sm:size-10" />
						<span>
							<a href="https://explorer.ens.domains" target="_blank" rel="noreferrer" title="Open the ENS Explorer" className="text-ens-blue decoration-2 underline-offset-4 hover:underline">
								ENS
							</a>
							prite
						</span>
					</h1>
					{/* just the icon where that keeps the header on one line (on a phone it's two anyway) */}
					<Button asChild variant="outline" size="sm" title="View on OpenSea" className="hover:border-ens-blue hover:bg-ens-blue/10 dark:hover:border-ens-blue dark:hover:bg-ens-blue/20 min-[30.5rem]:max-[46rem]:w-7 min-[30.5rem]:max-[46rem]:px-0">
						<a href={OPENSEA_URL} target="_blank" rel="noreferrer">
							<OpenSeaIcon className="text-ens-blue" />
							<span className="min-[30.5rem]:max-[46rem]:hidden">
								<span className="max-[22.5rem]:hidden">View on </span>OpenSea
							</span>
						</a>
					</Button>
				</div>
				<div className="ml-auto flex flex-wrap items-center gap-2">
					<Choice<CostUnit>
						look="small"
						label="Show costs in"
						value={unit}
						options={[
							['usd', 'USD', 'Show costs in dollars'],
							['eth', 'ETH', 'Show costs in ETH'],
						]}
						onChange={(costs) => save({ costs })}
					/>
					<ThemeToggle />
					<Select value={String(chain.id)} onValueChange={(v) => {
							save({ chainId: Number(v) });
							setLink(undefined);
						}} disabled={busy}>
						<SelectTrigger size="sm" className="bg-background sm:min-w-36" aria-label="Network">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{CHAINS.map((c) => (
								<SelectItem key={c.id} value={String(c.id)}>
									{c.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</header>

			<WalletBox w={wallet} chainId={chain.id} busy={busy} purpose="mint a sprite" />

			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
				<div className="grid min-w-0 gap-4">
					{source && (
						<Importer
							key={source.name + source.width + source.height + source.rgba.length}
							source={source}
							current={bitmap}
							size={importSize}
							colors={importColors}
							onSize={setImportSize}
							onColors={setImportColors}
							onMake={onMake}
							onDone={(b) => {
								set(b);
								setSource(undefined);
							}}
							onCancel={() => setSource(undefined)}
						/>
					)}
					{!source && resizing && resized && (
						<Resizer
							bitmap={bitmap}
							inks={inks}
							value={resizing}
							result={resized}
							preview={preview}
							onChange={setResizing}
							onApply={() => {
								set(fromSprite(resized));
								done();
							}}
							onCancel={done}
						/>
					)}
					<Editor
						editor={editor}
						sprite={drawn}
						address={address}
						hidden={!!source || !!resizing}
						onImport={(f) => void importFile(f)}
						onResize={() => setResizing(unchanged)}
						onPalette={() => setResizing({ ...unchanged, mode: 'palette' })}
					/>
				</div>
				{/* below both columns; narrow screens: under the editor */}
				<div className="min-w-0 empty:hidden lg:order-last lg:col-span-2">
					<LogView entries={log.entries} explorer={explorer} />
				</div>
				<div className="grid min-w-0 gap-4">
					<Mint
						sprite={sprite}
						action={action}
						fees={fees}
						unit={unit}
						testnet={chain.id !== mainnet.id}
						chainId={chain.id}
						contract={contract}
						account={account}
						tokens={owned.tokens ?? []}
						target={target}
						named={named}
						busy={busy}
						setting={setting}
						blocked={!contract ? `ENSprite isn't deployed on ${chain.name} yet.` : empty ? 'Draw something first.' : undefined}
						onTarget={(id) => {
							const token = owned.tokens?.find((t) => t.id === id);
							setOpened(token && { chainId: chain.id, id: token.id, sprite: token.sprite });
						}}
						onWrite={(to) => void write(to)}
						onAvatar={(id) => void setAvatar(id)}
					/>
					{!empty && (
						<Prices
							make={make}
							size={source ? importSize : (resizing?.size ?? bitmap.size)}
							colors={source ? importColors : (resizing?.colors ?? inks)}
							action={action}
							fees={fees}
							unit={unit}
							onPick={(size, colors) => {
								if (source) {
									setImportSize(size);
									setImportColors(colors);
								} else setResizing({ ...(resizing ?? unchanged), size, colors: Math.min(colors, paletteOf(look.palette)?.length ?? inks) });
							}}
						/>
					)}
					{contract && <OwnedTokens owned={owned} chainId={chain.id} contract={contract} account={account} selected={target} onOpen={(t) => open(t, chain.id)} />}
					{contract && <FindToken key={chain.id} client={client} contract={contract} account={account} onOpen={(t) => open(t, chain.id)} />}
				</div>
			</div>

			<footer className="mt-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
				<span>
					Created by{' '}
					<a href="https://x.com/adraffy" className="underline-offset-4 hover:underline dark:text-white">
						raffy.eth
					</a>
				</span>
				<a href="https://github.com/adraffy/ensprite" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline dark:text-white">
					<GitHubIcon className="size-4" /> GitHub
				</a>
				{contract && (
					<a href={`${explorer}/address/${contract}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline dark:text-white">
						<FileCodeIcon className="size-4" /> Contract
					</a>
				)}
				<a href={OPENSEA_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline dark:text-white">
					<OpenSeaIcon className="size-4" /> OpenSea
				</a>
			</footer>
		</div>
	);
}
