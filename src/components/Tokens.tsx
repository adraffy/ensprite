// Minted sprites: the connected account's, and anyone's by id or ENS name. Pick one to edit it.

import { type ReactNode, useState } from 'react';
import type { Address as AddressT } from 'viem';
import { DicesIcon, ExternalLinkIcon, ImagesIcon, SearchIcon } from 'lucide-react';
import { Address } from '@/components/Address';
import { CopyButton } from '@/components/CopyButton';
import { CHECKER, SpriteImage } from '@/components/Pixels';
import { Panel } from '@/components/Row';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { describe } from '@/lib/codec';
import { avatarString, type Client, findToken, isFindable, nftURL, randomToken, type Token } from '@/lib/nft';
import { errorMessage } from '@/lib/tx';
import type { Owned } from '@/lib/useOwned';
import { cn } from '@/lib/utils';

const Note = ({ children }: { children: ReactNode }) => <p className="w-full text-center text-sm text-muted-foreground">{children}</p>;

const ExplorerLink = ({ chainId, contract, id }: { chainId: number; contract: AddressT; id: bigint }) => (
	<a
		href={nftURL(chainId, contract, id)}
		target="_blank"
		rel="noreferrer"
		title={`ENSprite #${id} on Etherscan`}
		aria-label={`ENSprite #${id} on Etherscan`}
		// (above the button that covers the card, and easier to hit than it looks)
		className="relative z-10 -m-1 rounded p-1 text-muted-foreground outline-none hover:text-ens-blue focus-visible:ring-2 focus-visible:ring-ring"
	>
		<ExternalLinkIcon className="size-3" />
	</a>
);

export function OwnedTokens({
	owned,
	chainId,
	contract,
	account,
	selected,
	onOpen,
}: {
	owned: Owned;
	chainId: number;
	contract: AddressT;
	account?: AddressT;
	selected?: bigint;
	onOpen: (token: Token) => void;
}) {
	const { tokens, error } = owned;
	return (
		<Panel title={tokens?.length ? `My Sprites (${tokens.length})` : 'My Sprites'} icon={<ImagesIcon />} tone="record">
			<div className="flex max-h-96 flex-wrap justify-center gap-2 overflow-y-auto px-3 pt-2 pb-3" data-testid="owned">
				{!account ? (
					<Note>Connect a wallet to see its sprites.</Note>
				) : error ? (
					<p className="text-sm text-red-700 dark:text-red-400">{error}</p>
				) : !tokens ? (
					<Spinner />
				) : !tokens.length ? (
					<Note>None yet: draw one and mint it.</Note>
				) : (
					tokens.map((token) => (
						<div
							key={String(token.id)}
							className={cn('relative grid justify-items-center gap-1 rounded-lg border bg-background p-1.5 text-center text-xs hover:border-ens-blue', token.id === selected && 'border-ens-blue ring-1 ring-ens-blue')}
						>
							{/* all of the card, but for the link */}
							<button
								type="button"
								title={`Edit ENSprite #${token.id}`}
								aria-label={`Edit ENSprite #${token.id}`}
								onClick={() => onOpen(token)}
								className="absolute inset-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
							/>
							<span className={cn('block overflow-hidden rounded', CHECKER)}>
								<SpriteImage sprite={token.sprite} className="size-20" />
							</span>
							<span className="flex items-center gap-1.5 font-medium">
								#{String(token.id)}
								<ExplorerLink chainId={chainId} contract={contract} id={token.id} />
							</span>
							<span className="text-[0.65rem] leading-none whitespace-nowrap text-muted-foreground">{describe(token.sprite)}</span>
						</div>
					))
				)}
			</div>
		</Panel>
	);
}

export function FindToken({ client, contract, account, onOpen }: { client: Client; contract: AddressT; account?: AddressT; onOpen: (token: Token) => void }) {
	const [text, setText] = useState('');
	const [found, setFound] = useState<Token>();
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState<'find' | 'random'>();
	const ready = isFindable(text) && !busy;

	const look = async (how: 'find' | 'random') => {
		setBusy(how);
		setError(undefined);
		// (what's there isn't what was looked for)
		if (how === 'random') setText('');
		try {
			setFound(await (how === 'find' ? findToken(client, contract, text) : randomToken(client, contract, found?.id)));
		} catch (err) {
			setFound(undefined);
			setError(errorMessage(err));
		} finally {
			setBusy(undefined);
		}
	};

	return (
		<Panel title="Find a Sprite" icon={<SearchIcon />} tone="primary">
			<div className="grid gap-3 px-3 pt-2 pb-3">
				<form
					className="flex gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (ready) void look('find');
					}}
				>
					<Input
						placeholder="Id or ENS name"
						aria-label="Sprite id or ENS name"
						title="With a name: the sprite that is its avatar"
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						value={text}
						onChange={(e) => setText(e.target.value.trim())}
						className="bg-background"
					/>
					<Button type="submit" variant="outline" className="bg-background" disabled={!ready}>
						{busy === 'find' ? <Spinner /> : <SearchIcon />} Find
					</Button>
					<Button type="button" variant="outline" size="icon" className="bg-background" disabled={!!busy} onClick={() => void look('random')} title="A random sprite" aria-label="A random sprite">
						{busy === 'random' ? <Spinner /> : <DicesIcon />}
					</Button>
				</form>
				{error && <p className="text-center text-sm text-red-700 dark:text-red-400">{error}</p>}
				{found && (
					<div className="flex items-center gap-3" data-testid="found">
						<span className={cn('block shrink-0 overflow-hidden rounded border', CHECKER)}>
							<SpriteImage sprite={found.sprite} className="size-24" alt={`ENSprite #${found.id}`} />
						</span>
						<div className="grid min-w-0 gap-1 text-sm">
							<span className="flex items-center gap-1.5 font-semibold">
								ENSprite #{String(found.id)}
								<ExplorerLink chainId={client.chain.id} contract={contract} id={found.id} />
							</span>
							<span className="text-muted-foreground">
								{describe(found.sprite)} • owned by {found.owner === account ? 'you' : ''}
							</span>
							{found.owner !== account && <Address address={found.owner} chainId={client.chain.id} className="text-xs" />}
							<div className="flex flex-wrap gap-1.5 pt-1">
								<Button variant="outline" size="xs" className="bg-background" onClick={() => onOpen(found)}>
									{found.owner === account ? 'Edit' : 'Edit a copy'}
								</Button>
								<CopyButton value={avatarString(client.chain.id, contract, found.id)} label="avatar string">
									Avatar
								</CopyButton>
							</div>
						</div>
					</div>
				)}
			</div>
		</Panel>
	);
}
