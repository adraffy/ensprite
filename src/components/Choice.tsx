// Settings: a segmented control (one of a few options), a slider, and a label beside either.

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Choice<T extends string | number>({
	label,
	value,
	options,
	onChange,
	disabled,
	look = 'normal',
}: {
	label: string;
	value: T | undefined;
	options: readonly (readonly [value: T, text: ReactNode, title?: string])[];
	onChange: (value: T) => void;
	disabled?: boolean;
	/** `large`: for icons, as wide as `--tool`; `small`: as high as a small button */
	look?: 'small' | 'normal' | 'large';
}) {
	return (
		<div role="radiogroup" aria-label={label} className={cn('inline-flex border border-input bg-background', look === 'small' ? 'rounded-md p-px' : 'flex-wrap rounded-lg p-0.5')}>
			{options.map(([v, text, title]) => (
				<button
					key={v}
					type="button"
					role="radio"
					aria-checked={v === value}
					title={title}
					disabled={disabled}
					onClick={() => onChange(v)}
					className={cn(
						'inline-flex items-center justify-center gap-1 font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
						look === 'small' ? 'h-6 rounded-[5px] px-1.5 text-xs' : 'rounded-md text-[0.8rem]',
						look === 'normal' && 'h-6.5 px-2 [&_svg]:size-3.5',
						look === 'large' && 'relative h-9 w-(--tool,2.25rem) pointer-coarse:h-10 @min-[36rem]:h-10 [&_svg]:size-5 @min-[36rem]:[&_svg]:size-5.5',
						v === value ? 'bg-ens-blue text-white' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
					)}
				>
					{text}
				</button>
			))}
		</div>
	);
}

/** a setting, beside its label (lined up with the sliders) */
export function Option({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<div className="flex flex-wrap items-center gap-2">{children}</div>
		</div>
	);
}

/** a labeled range, its value on the right; double click: back to `reset` */
export function Slider({
	label,
	value,
	min,
	max,
	step = 1,
	reset,
	format = String,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	step?: number;
	reset?: number;
	format?: (v: number) => string;
	onChange: (v: number) => void;
}) {
	return (
		<label className="grid grid-cols-[5.5rem_1fr_2.75rem] items-center gap-2 text-sm">
			<span className="text-muted-foreground">{label}</span>
			<input
				type="range"
				min={min}
				max={max}
				step={step}
				value={value}
				onChange={(e) => onChange(Number(e.target.value))}
				onDoubleClick={() => reset !== undefined && onChange(reset)}
				title={reset !== undefined ? 'Double click to reset' : undefined}
				className="w-full accent-blue-600 dark:accent-ens-blue"
			/>
			<span className="text-right font-mono text-xs tabular-nums">{format(value)}</span>
		</label>
	);
}
