import { __ } from '@wordpress/i18n';

export const AiLabelToggle = ({ generation, className }) => (
	<label className={`flex items-center gap-2 ${className}`}>
		<input
			type="checkbox"
			checked={generation.disclose}
			onChange={(change) => generation.setDisclose(change.target.checked)}
			className="size-4 accent-agentx-checkbox"
		/>
		<span>
			{
				// translators: Checkbox under the AI Agent's image generator that adds a visible "AI Generated" mark onto the generated image.
				__('Label image as AI-generated', 'extendify-local')
			}
		</span>
	</label>
);
