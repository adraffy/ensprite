import { MoonIcon, SunIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toggleTheme } from '@/lib/theme';

/** light ↔ dark (the first visit follows the system) */
export function ThemeToggle() {
	return (
		<Button
			variant="ghost"
			size="icon"
			className="relative rounded-full text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-[18px]"
			aria-label="Toggle light / dark"
			title="Toggle light / dark"
			onClick={toggleTheme}
		>
			<SunIcon className="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
			<MoonIcon className="absolute scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
		</Button>
	);
}
