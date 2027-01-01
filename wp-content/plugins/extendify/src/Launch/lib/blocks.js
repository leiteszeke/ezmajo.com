import { escapeAttribute } from '@wordpress/escape-html';

export const addIdAttributeToBlock = (blockCode, id) =>
	blockCode.replace(
		/(<div\s[^>]*class="[^"]*\bwp-block-group\b[^"]*")/,
		`$1 id="${escapeAttribute(id)}"`,
	);
