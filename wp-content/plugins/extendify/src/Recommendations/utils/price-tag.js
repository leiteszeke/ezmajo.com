import { createElement, Fragment } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';

const FORMATTING = ['strong', 'em', 'del'];

const elementsOf = (node) =>
	[...node.childNodes].map((child, key) => {
		if (child.nodeType === Node.TEXT_NODE) return child.textContent;
		const tag = child.nodeName.toLowerCase();
		const inner = elementsOf(child);
		return createElement(
			FORMATTING.includes(tag) ? tag : Fragment,
			{ key },
			...inner,
		);
	});

// Encoded markup passes the server's kses, then becomes real tags once decoded.
export const priceTagOf = (tag) =>
	elementsOf(
		new DOMParser().parseFromString(decodeEntities(tag), 'text/html').body,
	);
