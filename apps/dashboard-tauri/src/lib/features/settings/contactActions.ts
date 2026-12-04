import type { ActionContext, AppAction } from '#lib/app/actions.ts';
import { submitMock } from '#lib/shared/forms/submission.svelte.ts';

export type ContactAction = { type: 'contact.send' };
export function handleContactAction(
	action: AppAction,
	{ session, open }: ActionContext,
) {
	if (action.type !== 'contact.send') return false;
	const send = async () => {
		session.retrySubmission = () => void send();
		const sent = await session.submission.run(
			() => ({
				...(!session.values['contact.subject']?.trim() && {
					'contact.subject': 'Enter a subject.',
				}),
				...(!session.values['contact.message']?.trim() && {
					'contact.message': 'Enter a message.',
				}),
			}),
			() =>
				submitMock(() => {
					delete session.values['contact.subject'];
					delete session.values['contact.message'];
				}),
		);
		if (sent) open('settings.message-sent', false);
	};
	void send();
	return true;
}
