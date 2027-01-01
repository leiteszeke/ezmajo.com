// The paste schema keeps an href whatever its scheme, and a click here runs as the user.
const CLICKABLE = ['http:', 'https:', 'mailto:'];
const LOADABLE = ['http:', 'https:'];
// Model text never needs these, and each can run code or load another document.
const DROPPED =
	'script, style, iframe, frame, object, embed, base, link, meta, form, svg, math, template, noscript';
const URLS = ['src', 'action', 'formaction', 'poster', 'data', 'xlink:href'];

const schemeOf = (url) => {
	try {
		return new URL(url, window.location.origin).protocol;
	} catch {
		return null;
	}
};

// A block comment skips the paste filter, so model HTML is cleaned here.
export const withSafeLinks = (html) => {
	if (!html || !html.includes('<')) return html;

	// Without <body>, a leading <meta> or <style> lands in head, unchecked.
	const doc = new DOMParser().parseFromString(`<body>${html}`, 'text/html');
	for (const element of doc.body.querySelectorAll(DROPPED)) element.remove();
	for (const element of doc.body.querySelectorAll('*')) {
		for (const { name, value } of [...element.attributes]) {
			const lower = name.toLowerCase();
			const unsafe =
				lower.startsWith('on') ||
				lower === 'srcdoc' ||
				lower === 'srcset' ||
				(lower === 'href' && !CLICKABLE.includes(schemeOf(value))) ||
				(URLS.includes(lower) && !LOADABLE.includes(schemeOf(value)));
			if (unsafe) element.removeAttribute(name);
		}
	}

	// Live innerHTML can parse the original differently, as with <noscript>.
	return doc.body.innerHTML;
};
