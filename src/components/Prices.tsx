// What the image would cost at every size and number of colors. All worked out here (the gas price is the only request):
// the image is reduced and measured at each, a few milliseconds at a time, once it stops changing.

import { useEffect, useState } from 'react';
import { CoinsIcon } from 'lucide-react';
import type { Make } from '@/components/Importer';
import { Panel } from '@/components/Row';
import { SIZES } from '@/lib/bitmap';
import { encodedLength } from '@/lib/codec';
import { type Action, gasFor } from '@/lib/gas';
import { type Fees, formatCost, formatGwei } from '@/lib/useFees';
import { cn } from '@/lib/utils';

const COLORS = [2, 4, 8, 16, 32, 64];

type Cell = { length: number; /** it doesn't have that many colors to begin with */ fewer: boolean };

export function Prices({
	make,
	size,
	colors,
	action,
	fees,
	onPick,
}: {
	make: Make;
	/** the image's, highlighted */
	size: number;
	colors: number;
	action: Action;
	fees?: Fees;
	onPick: (size: number, colors: number) => void;
}) {
	const [cells, setCells] = useState<{ make?: Make; list: (Cell | undefined)[] }>({ list: [] });
	useEffect(() => {
		let stopped = false;
		void (async () => {
			await new Promise((f) => setTimeout(f, 250));
			const list: (Cell | undefined)[] = [];
			for (const size of SIZES) {
				for (const colors of COLORS) {
					if (stopped) return;
					const sprite = make(size, colors);
					list.push({ length: encodedLength(sprite), fewer: sprite.palette.filter(Boolean).length <= colors / 2 });
					await new Promise((f) => setTimeout(f));
				}
				if (stopped) return;
				setCells({ make, list: [...list] });
			}
		})();
		return () => {
			stopped = true;
		};
	}, [make]);
	const stale = cells.make !== make;
	const column = COLORS.findIndex((c) => c >= colors);
	return (
		<Panel title={`${fees?.usd ? 'Prices' : 'Gas'} to ${action === 'update' ? 'redraw' : 'mint'}`} icon={<CoinsIcon />} tone="addrs">
			<div className="px-3 pt-1 pb-3">
				<table className={cn('w-full table-fixed text-center text-xs tabular-nums transition-opacity', stale && 'opacity-60')} data-testid="prices">
					<thead className="text-muted-foreground">
						<tr>
							<th className="w-9 py-1 text-left font-normal">size</th>
							{COLORS.map((c) => (
								<th key={c} className="py-1 font-normal">
									{c} col
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{SIZES.map((s, i) => (
							<tr key={s}>
								<th className="text-left font-normal text-muted-foreground">{s}</th>
								{COLORS.map((c, j) => {
									const cell = cells.list[i * COLORS.length + j];
									const gas = cell && gasFor(action, cell.length);
									return (
										<td key={c} className="p-px">
											<button
												type="button"
												disabled={!cell}
												onClick={() => onPick(s, c)}
												title={cell && `${s}×${s} in ${cell.fewer ? 'fewer than ' : ''}${c} colors: ${cell.length} bytes, ${gas!.toLocaleString()} gas`}
												className={cn(
													'h-6 w-full rounded-sm outline-none hover:bg-emerald-200 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-emerald-800',
													cell?.fewer && 'text-muted-foreground/60',
													s === size && j === column && 'bg-ens-blue font-medium text-white hover:bg-ens-blue dark:hover:bg-ens-blue',
												)}
											>
												{gas ? (fees?.usd ? formatCost(gas, fees) : `${Math.round(gas / 1000)}k`) : '·'}
											</button>
										</td>
									);
								})}
							</tr>
						))}
					</tbody>
				</table>
				<p className="pt-2 text-center text-xs text-muted-foreground">
					For this image{fees?.usd ? `, at ${formatGwei(fees.gasPrice)}` : ''}. Pick one to use it.
				</p>
			</div>
		</Panel>
	);
}
