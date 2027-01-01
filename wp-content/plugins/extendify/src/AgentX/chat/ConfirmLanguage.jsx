import { OneButtonCard } from '@agentx/chat/OneButtonCard';
import { saveSetting } from '@agentx/lib/settings';
import { requestTurn } from '@agentx/state/plan';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

// A language set by mistake leaves a site and dashboard the user may not read, so only the button saves it.
export const ConfirmLanguage = ({ part, onAnswer }) => {
	const { value, question } = part.input;
	const [busy, setBusy] = useState(false);

	const answer = async (save) => {
		setBusy(true);
		try {
			await onAnswer(save);
		} catch {
			setBusy(false);
		}
	};

	return (
		<OneButtonCard
			text={question}
			button={
				// translators: Button on the AI Agent's card asking whether to change the language of the user's website and its dashboard; it makes the change.
				__('Change language', 'extendify-local')
			}
			dismiss={
				// translators: Button on the AI Agent's card asking whether to change the language of the user's website; it closes the card and leaves the language as it is.
				__('Cancel', 'extendify-local')
			}
			busy={busy}
			onPress={() =>
				answer(() => saveSetting('language', value, { turn: requestTurn() }))
			}
			onDismiss={() => answer(async () => ({ canceled: true }))}
			demo={Boolean(part.demoState)}
		/>
	);
};
