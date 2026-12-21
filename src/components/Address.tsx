import { getAddress } from 'viem';
import { explorerURL } from '@/lib/nft';
import { cn } from '@/lib/utils';

/** Checksummed address that links to the chain's block explorer. */
export function Address({ address, chainId, className }: { address: string; chainId: number; className?: string }) {
	const checksummed = getAddress(address);
	return (
		<a
			className={cn(
				'font-mono text-sm break-all text-blue-700 underline-offset-4 hover:underline dark:text-blue-400',
				className,
			)}
			href={`${explorerURL(chainId)}/address/${checksummed}`}
			target="_blank"
			rel="noreferrer"
		>
			{checksummed}
		</a>
	);
}
