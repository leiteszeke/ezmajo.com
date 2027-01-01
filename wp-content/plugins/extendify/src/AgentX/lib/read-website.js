import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

const MOST_WORDS = 6000;
const TIMEOUT_MS = 15000;

const addressOf = (url) => {
	const raw = String(url ?? '').trim();
	try {
		return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
	} catch {
		return null;
	}
};

const hostOf = (address) => address.hostname.replace(/^www\./, '');

const wordsOf = (html) => {
	const doc = new DOMParser().parseFromString(html, 'text/html');
	for (const node of doc.querySelectorAll(
		'script, style, noscript, template',
	)) {
		node.remove();
	}
	const words = (doc.body?.textContent ?? '')
		.replace(/[ \t]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();
	return { title: doc.title.trim(), words: words.slice(0, MOST_WORDS) };
};

// Never through the site's server: a host can flag outbound fetches as abuse.
const fromBrowser = async (address) => {
	const response = await fetch(address.href, {
		credentials: 'omit',
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!response.ok) return null;
	const read = wordsOf(await response.text());
	return read.words ? read : null;
};

export const readWebsite = async ({ url }) => {
	const address = addressOf(url);
	if (!address) return { url, failed: true };
	if (hostOf(address) === hostOf(new URL(window.location.href))) {
		return apiFetch({
			path: addQueryArgs('/extendify/v1/agentx/read-page', {
				url: address.href,
			}),
		}).catch(() => ({ url: address.href, failed: true }));
	}
	const read = await fromBrowser(address).catch(() => null);
	return read
		? { url: address.href, ...read }
		: { url: address.href, failed: true };
};
