import { selectionFeedback } from '@tauri-apps/plugin-haptics';
import { isTauri, operatingSystem } from '#lib/config.ts';

/** Short, optional feedback for a real slider step. Never block the control. */
export function tickSelection() {
	if (typeof navigator === 'undefined') return;
	if (isTauri) {
		const system = operatingSystem();
		// iPadOS can request a desktop-style user agent.
		const touchIPad = system === 'macos' && navigator.maxTouchPoints > 1;
		if (system === 'ios' || system === 'android' || touchIPad)
			void selectionFeedback().catch(() => {});
		return;
	}
	try {
		navigator.vibrate?.(8);
	} catch {
		// Some browsers or device policies disallow vibration.
	}
}
