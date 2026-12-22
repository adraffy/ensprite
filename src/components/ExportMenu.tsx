// Take the drawing elsewhere: a link that opens it here, or a file.

import { type ReactNode, useEffect, useState } from 'react';
import { CheckIcon, DownloadIcon, FileCodeIcon, ImageIcon, LinkIcon, XIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Button } from '@/components/ui/button';
import type { Bitmap } from '@/lib/bitmap';
import { copyText } from '@/lib/clipboard';
import type { Sprite } from '@/lib/codec';
import { download, linkToDrawing, toPNG } from '@/lib/share';
import { toSVG } from '@/lib/svg';

/** a PNG that's large enough anywhere, with whole pixels */
const LARGE = 1024;

function Item({ icon, name, note, disabled, onSelect }: { icon: ReactNode; name: string; note: string; disabled?: boolean; onSelect: () => void }) {
	return (
		<DropdownMenu.Item
			disabled={disabled}
			onSelect={onSelect}
			className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 outline-none select-none focus:bg-accent data-disabled:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground"
		>
			{icon}
			<span className="grid leading-tight">
				<span className="text-sm font-medium">{name}</span>
				<span className="text-xs text-muted-foreground">{note}</span>
			</span>
		</DropdownMenu.Item>
	);
}

export function ExportMenu({
	bitmap,
	sprite,
	address,
	disabled,
	className,
}: {
	bitmap: Bitmap;
	/** undefined: too many colors */
	sprite?: Sprite;
	/** the link of the sprite that's open, if it's as it was; else the link has the drawing in it */
	address: string;
	disabled: boolean;
	className?: string;
}) {
	const [state, setState] = useState<'copied' | 'failed'>();
	useEffect(() => {
		if (!state) return;
		const timer = setTimeout(() => setState(undefined), 1500);
		return () => clearTimeout(timer);
	}, [state]);
	const { size } = bitmap;
	const large = Math.floor(LARGE / size);
	const name = `ensprite${address.replace(/\W+/g, '-')}`;
	const copyLink = () =>
		copyText(location.href.replace(/#.*$/, '') + (address || linkToDrawing(sprite!))).then(
			() => setState('copied'),
			() => setState('failed'),
		);
	const png = async (scale: number) => download(await toPNG(bitmap, scale), `${name}-${size * scale}px.png`);
	return (
		<DropdownMenu.Root modal={false}>
			<DropdownMenu.Trigger asChild>
				<Button variant="outline" size="lg" className={className} disabled={disabled} title="A link to this drawing, or a file">
					{state === 'copied' ? <CheckIcon /> : state ? <XIcon /> : <DownloadIcon />} {state === 'copied' ? 'Copied' : state ? 'Not copied' : 'Export'}
				</Button>
			</DropdownMenu.Trigger>
			<DropdownMenu.Portal>
				<DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-52 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
					<Item icon={<LinkIcon />} name="Copy link" note={address ? 'Opens this sprite here' : 'Opens this drawing here'} disabled={!sprite} onSelect={() => void copyLink()} />
					<Item icon={<ImageIcon />} name="PNG" note={`Large: ${size * large}px`} onSelect={() => void png(large)} />
					<Item icon={<ImageIcon />} name="PNG" note={`Actual size: ${size}px`} onSelect={() => void png(1)} />
					<Item icon={<FileCodeIcon />} name="SVG" note="As the contract draws it" disabled={!sprite} onSelect={() => download(new Blob([toSVG(sprite!)], { type: 'image/svg+xml' }), `${name}.svg`)} />
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	);
}
