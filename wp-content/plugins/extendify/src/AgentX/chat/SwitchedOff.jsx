import { NewTabLink } from '@agentx/chat/NewTabLink';
import { CARD_SHAPE } from '@agentx/chat/styles';
import { SWITCHES } from '@agentx/lib/abilities';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

export const SwitchedOff = ({ part }) => {
	const { plugin, page } = SWITCHES[part.output.switchedOff];
	const { adminUrl = '/wp-admin/' } = window.extSharedData ?? {};

	return (
		<p
			className={`m-0 max-w-agentx-card border-agentx-cards-border bg-agentx-cards text-agentx-cards-ink ${CARD_SHAPE}`}
		>
			{createInterpolateElement(
				sprintf(
					// translators: %s is the name of a plugin on the user's site, like Duplicator. Shown in the AI Agent's chat when that plugin refuses an action, like deleting a backup, because its own setting for sensitive actions is off. <a> links to that setting.
					__(
						'%s keeps this off for AI assistants. <a>Allow sensitive actions in its settings</a>',
						'extendify-local',
					),
					plugin,
				),
				{ a: <NewTabLink href={`${adminUrl}${page}`} className="underline" /> },
			)}
		</p>
	);
};
