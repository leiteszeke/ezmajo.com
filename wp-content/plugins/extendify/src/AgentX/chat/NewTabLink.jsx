import { __ } from '@wordpress/i18n';
import { external, Icon } from '@wordpress/icons';

export const NewTabMark = ({ size, className }) => (
	<>
		<Icon icon={external} size={size} className={className} />
		<span className="sr-only">
			{
				// translators: Read by screen readers right after a link or button in the AI Agent, saying it opens a page in a new browser tab.
				__('(opens in a new tab)', 'extendify-local')
			}
		</span>
	</>
);

export const InlineNewTabMark = () => (
	<NewTabMark
		size={14}
		className="ms-0.5 inline-block fill-current align-[-2px]"
	/>
);

// Leaving the shell drops the conversation, so links open in a new tab.
export const NewTabLink = ({ children, className = '', ...link }) => (
	<a
		{...link}
		target="_blank"
		rel="noopener noreferrer"
		className={`agentx-focus rounded-xs ${className}`}
	>
		{children}
		<InlineNewTabMark />
	</a>
);
