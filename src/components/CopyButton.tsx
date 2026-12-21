import { useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { copyText } from '@/lib/clipboard';
import { cn } from '@/lib/utils';

export function CopyButton({
	value,
	label,
	bare = false,
	size = 'md',
	tooltip,
	children,
}: {
	value: string | null;
	label: string;
	/** a borderless icon (for inline values) */
	bare?: boolean;
	/** bare icon size: sm in mini-tables, md elsewhere; lg: a larger outlined button (a row's corner) */
	size?: 'sm' | 'md' | 'lg';
	/** the tooltip (default: the value) */
	tooltip?: string;
	children?: ReactNode;
}) {
	const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					variant={bare ? 'ghost' : 'outline'}
					size="xs"
					className={cn(
						// green on hover and once copied, like the original's --copied-color
						'hover:bg-[#8f8] hover:text-black dark:hover:bg-[#8f8]',
						bare
							? cn(
									'p-0 text-muted-foreground',
									size === 'sm' ? 'size-5 [&_svg]:size-3.5' : 'size-6 [&_svg]:size-4',
								)
							: cn('bg-background', size === 'lg' && 'size-7 p-0 [&_svg]:size-4'),
						state === 'copied' && 'bg-[#8f8] text-black dark:bg-[#8f8]',
						state === 'failed' && 'border-red-500 text-red-700 dark:text-red-400',
					)}
					disabled={value === null}
					aria-label={`Copy ${label}`}
					onClick={() => {
						if (value === null) return;
						copyText(value).then(
							() => setState('copied'),
							() => setState('failed'),
						);
						setTimeout(() => setState('idle'), 1200);
					}}
				>
					{state === 'copied' ? <CheckIcon /> : state === 'failed' ? <XIcon /> : <CopyIcon />}
					{children}
				</Button>
			</TooltipTrigger>
			<TooltipContent className={cn('max-w-sm break-all', !tooltip && 'font-mono')}>
				{tooltip ?? value ?? `can't compute ${label}`}
			</TooltipContent>
		</Tooltip>
	);
}
