import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

import { TONES, type Tone } from './tones';

export type { Tone };

/**
 * A card with its title centered on the top border (a fieldset legend),
 * and an optional tab attached to the top-right corner (eg. timing stats).
 */
export function Panel({
	title,
	icon,
	tone = 'default',
	corner,
	className,
	children,
}: {
	title: ReactNode;
	/** a small icon before the title */
	icon?: ReactNode;
	tone?: Tone;
	/** attached to the top-right corner, eg. a loader or timing stats */
	corner?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<fieldset
			className={cn(
				'relative min-w-0 rounded-lg border shadow-xs',
				// narrow screens: edge to edge (cancels the page padding), no side borders or rounding
				'max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-none',
				TONES[tone],
				className,
			)}
		>
			{/* above the content (a row that tints up to the border, eg. Primary Name's wallet row, mustn't cover it) */}
			<legend className="relative z-10 mx-auto mb-px px-2 text-[15.5px] leading-6 font-semibold">
				{icon ? (
					<span className="inline-flex items-center gap-1.5 [&>svg]:size-[15px]">
						{icon}
						{title}
					</span>
				) : (
					title
				)}
			</legend>
			{corner !== undefined && (
				// the padding box starts below the legend; the border runs through the legend's middle (leading-6: 24px, plus mb-px)
				<div className="absolute -top-[14px] right-0 z-10 flex items-center rounded-tr-[calc(var(--radius-lg)-1px)] rounded-bl-md max-sm:rounded-tr-none border-b border-l border-inherit bg-background/80 px-1.5 py-0.5 backdrop-blur-sm">
					{corner}
				</div>
			)}
			{children}
		</fieldset>
	);
}

/** A titled result row: a {@link Panel} with padded, wrapping content */
export function Row({
	label,
	icon,
	tone = 'default',
	aside,
	className,
	children,
}: {
	label: ReactNode;
	/** a small icon before the title */
	icon?: ReactNode;
	tone?: Tone;
	className?: string;
	/** attached to the top-right corner, eg. a loader or timing stats */
	aside?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Panel title={label} icon={icon} tone={tone} corner={aside} className={className}>
			<div
				className={cn(
					'flex min-w-0 flex-wrap items-center gap-2 px-3 pt-0 pb-3 wrap-break-word',
					// leave room for the corner tab
					aside !== undefined && 'pr-24',
				)}
			>
				{children}
			</div>
		</Panel>
	);
}
