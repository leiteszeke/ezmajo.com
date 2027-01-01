import { TEXT_BUTTON } from '@agentx/chat/ResolveChanges';
import { CARD_SHAPE, PRESS } from '@agentx/chat/styles';
import { siteFrame } from '@agentx/lib/block-box';
import { useCardKeys } from '@agentx/lib/keyboard';
import { __ } from '@wordpress/i18n';

export const TranslatedPage = ({ original, editor, demo }) => {
	const keys = useCardKeys(demo);
	return (
		<section
			{...keys}
			// translators: Screen reader name for the AI Agent's notice that it can't edit a translated page of the user's website.
			aria-label={__('Translated page', 'extendify-local')}
			className={`agentx-focus relative flex flex-col gap-2 ${CARD_SHAPE} border-agentx-confirm-card-border bg-agentx-confirm-card text-agentx-confirm-card-ink`}
		>
			<p className="m-0 min-w-0 break-words">
				{
					// translators: Shown in the AI Agent's chat, which is locked while the user's website shows a page translated into another language.
					__("Translated pages can't be edited here.", 'extendify-local')
				}
			</p>
			{(editor || original) && (
				<div className="flex flex-wrap items-center justify-end gap-1">
					{editor && (
						<a
							href={editor}
							target="_blank"
							rel="noopener noreferrer"
							className={`text-current no-underline ${TEXT_BUTTON}`}
						>
							<span>
								{
									// translators: A link on the AI Agent's notice about a translated page; it opens Weglot's visual editor, where the translation can be edited. Weglot is a product name; keep it as is.
									__('Edit content with Weglot', 'extendify-local')
								}
							</span>
							<span className="sr-only">
								{
									// translators: Read by screen readers right after an option in the small menu over the user's website, saying it opens in a new browser tab.
									__('(opens in a new tab)', 'extendify-local')
								}
							</span>
						</a>
					)}
					{original && (
						<button
							type="button"
							onClick={() =>
								siteFrame()?.contentWindow.location.assign(original)
							}
							className={`agentx-focus shrink-0 rounded-agentx-control border-0 bg-agentx-cards-primary px-3 py-1.5 font-agentx-button text-agentx-cards-primary-ink ${PRESS} enabled:hover:brightness-(--agentx-hover-brightness)`}
						>
							{
								// translators: A button on the AI Agent's notice about a translated page; it shows the same page in the website's original language, where the AI Agent can edit it.
								__('Open original page', 'extendify-local')
							}
						</button>
					)}
				</div>
			)}
		</section>
	);
};
