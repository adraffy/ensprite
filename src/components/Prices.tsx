// What the image would cost at every size and number of colors. All worked out here (useFees.ts has the only requests):
// the image is reduced and measured at each, a few milliseconds at a time, once it stops changing. Neighbors that cost the
// same are one outlined region with one label, but every cell can be picked. The columns end at the colors it has.

import { useEffect, useMemo, useState } from 'react';
import { CoinsIcon } from 'lucide-react';
import type { Make } from '@/components/Importer';
import { Panel } from '@/components/Row';
import { SIZES } from '@/lib/bitmap';
import { describeSize, encodedLength, MAX_COLORS, MAX_SIZE } from '@/lib/codec';
import { type Action, gasFor } from '@/lib/gas';
import { largestRect, type Rect, regionsOf } from '@/lib/regions';
import { type CostUnit, type Fees, formatCost, formatGwei, knownUnit } from '@/lib/useFees';
import { cn } from '@/lib/utils';

const COLORS = [2, 4, 8, 16, 32, MAX_COLORS];

/** `colors`: how many it ended up with */
type Cell = { length: number; colors: number };
type Grid = { make?: Make; columns: number[]; cells: Cell[] };

const pause = (ms = 0) => new Promise((f) => setTimeout(f, ms));

/** a few milliseconds at a time; undefined: stopped */
async function measure(make: Make, stopped: () => boolean): Promise<Grid | undefined> {
	const at = async (size: number, colors: number) => {
		const { palette, ...sprite } = make(size, colors);
		await pause();
		return { length: encodedLength({ palette, ...sprite }), colors: palette.filter(Boolean).length, full: palette.length === MAX_COLORS };
	};
	// as many colors as it has: more would change nothing
	const most = [];
	for (const size of SIZES) {
		if (stopped()) return;
		most.push(await at(size, MAX_COLORS));
	}
	const last = most.some((c) => c.full) ? MAX_COLORS : Math.max(1, ...most.map((c) => c.colors));
	// nor would fewer, if an import's palette is set
	const fixed = last > 2 && (await at(MAX_SIZE, 2)).colors > 2;
	const columns = [...(fixed ? [] : COLORS.filter((c) => c < last)), last];
	const cells: Cell[] = [];
	for (const [i, size] of SIZES.entries()) {
		for (const colors of columns) {
			if (stopped()) return;
			cells.push(colors === last ? most[i] : await at(size, colors));
		}
	}
	return { make, columns, cells };
}

export function Prices({
	make,
	size,
	colors,
	action,
	fees,
	unit,
	onPick,
}: {
	make: Make;
	/** the image's, highlighted */
	size: number;
	colors: number;
	action: Action;
	fees?: Fees;
	unit: CostUnit;
	/** see it at that size and number of colors */
	onPick: (size: number, colors: number) => void;
}) {
	const [{ make: made, columns, cells }, setGrid] = useState<Grid>({ columns: COLORS, cells: [] });
	useEffect(() => {
		let stopped = false;
		void (async () => {
			await pause(250);
			const grid = await measure(make, () => stopped);
			if (grid && !stopped) setGrid(grid);
		})();
		return () => {
			stopped = true;
		};
	}, [make]);
	const stale = made !== make;
	const width = columns.length;
	const last = columns[width - 1];
	const known = knownUnit(unit, fees);
	const row = SIZES.findIndex((s) => s === size);
	const column = columns.findIndex((c) => c >= Math.min(colors, last));
	const picked = row < 0 || column < 0 ? -1 : row * width + column;
	const costs = SIZES.flatMap((_, i) =>
		columns.map((_, j) => {
			const cell = cells[i * width + j];
			return cell ? formatCost(gasFor(action, cell.length), unit, fees, true) : '·';
		}),
	);
	const key = costs.join();
	/** labels by the cell they start in, and the cells that cost as much as the picked one, around it */
	const { labels, same } = useMemo(() => {
		const labels = new Map<number, Rect>();
		let same: number[] = [];
		for (const region of regionsOf(key.split(','), width)) {
			let rect = largestRect(region, width);
			if (region.includes(picked)) {
				same = region;
				rect = { x: picked % width, y: Math.floor(picked / width), w: 1, h: 1 };
			}
			labels.set(rect.y * width + rect.x, rect);
		}
		return { labels, same };
	}, [key, picked, width]);
	return (
		<Panel
			title={`${known === 'gas' ? 'Gas' : 'Price'} to ${action === 'update' ? 'Draw' : 'Mint'}`}
			icon={<CoinsIcon />}
		>
			<div className="px-3 pt-1 pb-3">
				<table
					className={cn('mx-auto w-full table-fixed border-separate border-spacing-0 text-center text-xs tabular-nums transition-opacity', stale && 'opacity-60')}
					// (few columns: not too wide)
					style={{ maxWidth: 40 + width * 80 }}
					data-testid="prices"
				>
					<thead className="text-muted-foreground">
						<tr>
							<th className="w-4" />
							<th className="w-6" />
							<th colSpan={width} scope="colgroup" className="pt-1 font-normal">
								colors
							</th>
						</tr>
						<tr>
							<th colSpan={2} />
							{columns.map((c) => (
								<th key={c} scope="col" className="pb-1 font-normal">
									{c}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{SIZES.map((s, i) => (
							<tr key={s}>
								{!i && (
									<th rowSpan={SIZES.length} scope="rowgroup" className="font-normal text-muted-foreground">
										<span className="inline-block rotate-180 [writing-mode:vertical-rl]">size</span>
									</th>
								)}
								<th scope="row" className="font-normal text-muted-foreground">
									{s}
								</th>
								{columns.map((c, j) => {
									const at = i * width + j;
									const cell = cells[at];
									const cost = costs[at];
									const label = labels.get(at);
									const title =
										cell &&
										`${describeSize(s, cell.colors)}: ${formatCost(gasFor(action, cell.length), unit, fees)}, ${cell.length} bytes, ${gasFor(action, cell.length).toLocaleString()} gas`;
									const [top, left] = [!i, !j];
									const [bottom, right] = [i === SIZES.length - 1, j === width - 1];
									return (
										<td key={c} className="relative p-0">
											<button
												type="button"
												disabled={!cell}
												onClick={() => onPick(s, c === last ? Math.max(c, colors) : c)}
												title={title}
												aria-label={title}
												aria-pressed={at === picked}
												className={cn(
													'block h-6 w-full border-emerald-600/30 bg-emerald-100/60 outline-none hover:bg-emerald-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:border-emerald-400/30 dark:bg-emerald-950/60 dark:hover:bg-emerald-800',
													(top || costs[at - width] !== cost) && 'border-t',
													(left || costs[at - 1] !== cost) && 'border-l',
													bottom && 'border-b',
													right && 'border-r',
													top && left && 'rounded-tl-md',
													top && right && 'rounded-tr-md',
													bottom && left && 'rounded-bl-md',
													bottom && right && 'rounded-br-md',
													same.includes(at) && 'bg-ens-blue/20 dark:bg-ens-blue/25',
													at === picked && 'bg-ens-blue hover:bg-ens-blue dark:bg-ens-blue dark:hover:bg-ens-blue',
												)}
											/>
											{label && (
												<span
													aria-hidden
													className={cn('pointer-events-none absolute top-0 left-0 z-10 grid place-items-center', at === picked && 'font-medium text-white')}
													style={{ width: `${label.w * 100}%`, height: `${label.h * 100}%` }}
												>
													{cost}
												</span>
											)}
										</td>
									);
								})}
							</tr>
						))}
					</tbody>
				</table>
				<p className="pt-2 text-center text-xs text-muted-foreground">
					{fees && (
						<span className="block">
							In {known === 'usd' ? `dollars, at ${formatGwei(fees.gasPrice)} and $${Math.round(fees.usd!).toLocaleString('en-US')} per ETH` : `ETH, at ${formatGwei(fees.gasPrice)}`}.
						</span>
					)}
					For this image. Pick one to try it.
				</p>
			</div>
		</Panel>
	);
}
