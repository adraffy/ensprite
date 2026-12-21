// The log of a wallet run: a line per step, its time (ms since the start), links to the explorer.

import { ScrollTextIcon } from 'lucide-react';
import { getAddress } from 'viem';
import { Row } from '@/components/Row';
import type { LogEntry } from '@/lib/tx';
import { cn } from '@/lib/utils';

/** a log line's text: function calls, eg. mint(), in cyan */
function LogText({ text }: { text: string }) {
	return (
		<span>
			{text.split(/(\b[a-zA-Z_]\w*\(\))/).map((part, i) =>
				i % 2 ? (
					<span key={i} className="text-cyan-700 dark:text-cyan-400">
						{part}
					</span>
				) : (
					part
				),
			)}
		</span>
	);
}

const LINK = 'break-all text-blue-700 underline-offset-4 hover:underline dark:text-blue-400';

/** the log, as a Row (nothing when empty) */
export function LogView({ entries, explorer }: { entries: LogEntry[]; explorer: string }) {
	if (!entries.length) return null;
	const t0 = entries[0]!.t;
	return (
		<Row label="Log" icon={<ScrollTextIcon />} tone="calldata">
			<pre className="grid w-full gap-0.5 font-mono text-xs whitespace-pre-wrap">
				{entries.map((e, i) => (
					<div
						key={i}
						className={cn(
							'flex flex-wrap gap-x-2',
							e.kind === 'error' && 'text-red-700 dark:text-red-400',
							e.kind === 'ok' && 'text-emerald-700 dark:text-emerald-400',
							e.kind === 'warn' && 'text-amber-700 dark:text-amber-400',
						)}
					>
						<span className="w-14 shrink-0 text-right text-muted-foreground tabular-nums">{Math.round(e.t - t0)}</span>
						<LogText text={e.text} />
						{e.address &&
							(/^0x0*$/.test(e.address) ? (
								<span className="text-muted-foreground italic">none</span>
							) : (
								<a href={`${explorer}/address/${e.address}`} target="_blank" rel="noreferrer" className={LINK}>
									{getAddress(e.address)}
								</a>
							))}
						{e.tx && (
							<a href={`${explorer}/tx/${e.tx}`} target="_blank" rel="noreferrer" className={LINK}>
								{e.tx}
							</a>
						)}
						{e.amount && <span className={"font-semibold text-teal-700 dark:text-teal-300"}>{e.amount}</span>}
						{e.after && <span>{e.after}</span>}
					</div>
				))}
			</pre>
		</Row>
	);
}
