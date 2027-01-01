import { withoutComments } from '@draft/lib/without-comments';
import { withSafeLinks } from '@shared/lib/safe-links';
import { pasteHandler, serialize } from '@wordpress/blocks';
import { useRef } from '@wordpress/element';

export const Completion = ({ completion }) => {
	// Parsed as InsertMenu parses it, so the preview shows what goes in.
	const blocks = pasteHandler({ plainText: withoutComments(completion) });
	const ref = useRef();

	return (
		<div
			ref={ref}
			style={{ fontSize: 'clamp(1em 1em 1em)' }}
			className="completion relative max-h-60 overflow-y-auto break-words px-5 pt-4"
			data-test="completion-input"
		>
			{Array.isArray(blocks) ? (
				<div
					dangerouslySetInnerHTML={{
						__html: withSafeLinks(serialize(blocks)),
					}}
				/>
			) : (
				<div dangerouslySetInnerHTML={{ __html: withSafeLinks(blocks) }} />
			)}
		</div>
	);
};
