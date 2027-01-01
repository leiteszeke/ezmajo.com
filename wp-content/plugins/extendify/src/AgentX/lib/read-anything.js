import { BLOCK, BLOCK_TYPE, siteFrame } from '@agentx/lib/block-box';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

const MOST_FOUND = 20;
const WORDS_LENGTH = 200;
const CONTENT_LENGTH = 3000;
const MOST_LISTED = 50;
const MOST_MEDIA = 30;
const EDGE_WIDTH = 400;
const EDGE_STEP = 4;
const MOSTLY = 50;
const UNSEEN = ['script', 'style', 'noscript', 'template'];
const LOOKS = [
	'color',
	'background-color',
	'background-image',
	'font-size',
	'font-family',
	'font-weight',
	'border',
	'border-radius',
	'box-shadow',
	'opacity',
	'mix-blend-mode',
	'filter',
	'backdrop-filter',
	'display',
	'position',
	'width',
	'height',
	'padding',
	'margin',
];
const UNSET = new Set([
	'',
	'none',
	'normal',
	'auto',
	'0px',
	'1',
	'static',
	'rgba(0, 0, 0, 0)',
]);
// The admin email stays out, so no personal data reaches the backend.
const SETTINGS = [
	'title',
	'description',
	'url',
	'language',
	'timezone',
	'date_format',
	'time_format',
	'start_of_week',
	'show_on_front',
	'page_on_front',
	'page_for_posts',
	'posts_per_page',
	'default_comment_status',
	'site_logo',
	'site_icon',
];
const ATTRIBUTES = [
	'src',
	'alt',
	'href',
	'content',
	'name',
	'property',
	'rel',
	'title',
	'aria-label',
];
const FIELDS = 'id,title,status,slug,link,template,area,source,featured_media';

const squeezed = (text, longest) =>
	(text ?? '').replace(/\s+/g, ' ').trim().slice(0, longest);

const lookOf = (element) => {
	const style = element.ownerDocument.defaultView.getComputedStyle(element);
	return Object.fromEntries(
		LOOKS.map((name) => [name, style.getPropertyValue(name)]).filter(
			([, value]) => !UNSET.has(value) && !/^0px none/.test(value),
		),
	);
};

// Another site's picture taints the canvas, so its edges stay unread.
const edgesOf = (image) => {
	if (!image.complete || !image.naturalWidth) return undefined;
	const width = Math.min(image.naturalWidth, EDGE_WIDTH);
	const height =
		Math.round((image.naturalHeight / image.naturalWidth) * width) || 1;
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext('2d', { willReadFrequently: true });
	try {
		context.drawImage(image, 0, 0, width, height);
		const { data } = context.getImageData(0, 0, width, height);
		const counts = { seeThrough: 0, white: 0, colored: 0 };
		const count = (x, y) => {
			const at = (y * width + x) * 4;
			if (data[at + 3] < 32) counts.seeThrough += 1;
			else if (data[at] > 235 && data[at + 1] > 235 && data[at + 2] > 235) {
				counts.white += 1;
			} else counts.colored += 1;
		};
		for (let x = 0; x < width; x += EDGE_STEP) {
			count(x, 0);
			count(x, height - 1);
		}
		for (let y = 0; y < height; y += EDGE_STEP) {
			count(0, y);
			count(width - 1, y);
		}
		const all = counts.seeThrough + counts.white + counts.colored;
		return Object.fromEntries(
			Object.entries(counts).map(([name, n]) => [
				name,
				`${Math.round((n / all) * 100)}%`,
			]),
		);
	} catch {
		return undefined;
	}
};

// What fills a picture's edges, so a white box can be told from the color behind it.
export const ownBackgroundOf = (image) => {
	const edges = edgesOf(image);
	if (!edges) return undefined;
	const share = (name) => Number.parseInt(edges[name], 10);
	if (share('seeThrough') >= MOSTLY) return 'see-through';
	if (share('white') >= MOSTLY) return 'white';
	return 'colored';
};

const pictureOf = (image) => {
	const edges = edgesOf(image);
	return {
		file: image.currentSrc || image.src,
		size: `${image.naturalWidth}x${image.naturalHeight}`,
		shown: `${image.clientWidth}x${image.clientHeight}`,
		...(edges && { edges }),
	};
};

// An inline script holds the admin's REST nonce.
const wordsOf = (element) => {
	if (element.localName === 'img' || element.closest(`head, ${UNSEEN}`)) {
		return '';
	}
	if (element.checkVisibility?.()) return element.innerText;
	// innerText of an element not drawn is its textContent, scripts included.
	const copy = element.cloneNode(true);
	for (const hidden of copy.querySelectorAll(UNSEEN.join())) hidden.remove();
	return copy.textContent;
};

const describe = (element) => {
	const block = element.closest(`[${BLOCK}]`);
	const inHead = Boolean(element.closest('head'));
	const box = element.getBoundingClientRect();
	const words = squeezed(wordsOf(element), WORDS_LENGTH);
	const attributes = Object.fromEntries(
		ATTRIBUTES.filter((name) => element.hasAttribute(name)).map((name) => [
			name,
			squeezed(element.getAttribute(name), WORDS_LENGTH),
		]),
	);
	return {
		tag: element.localName,
		...(block && {
			block: block.getAttribute(BLOCK),
			type: block.getAttribute(BLOCK_TYPE),
		}),
		...(element.classList.length && {
			classes: [...element.classList].slice(0, 8).join(' '),
		}),
		...(words && { words }),
		...attributes,
		...(!inHead &&
			(box.width || box.height) && {
				box: {
					top: Math.round(box.top + element.ownerDocument.defaultView.scrollY),
					left: Math.round(box.left),
					width: Math.round(box.width),
					height: Math.round(box.height),
				},
			}),
		...(!inHead && { look: lookOf(element) }),
		...(element.localName === 'img' && { picture: pictureOf(element) }),
	};
};

const withWords = (doc, asked) => {
	const found = new Set();
	const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
	for (
		let node = walker.nextNode();
		node && found.size < MOST_FOUND;
		node = walker.nextNode()
	) {
		const holder = node.parentElement;
		if (
			holder &&
			!UNSEEN.includes(holder.localName) &&
			node.textContent.toLowerCase().includes(asked)
		) {
			found.add(holder);
		}
	}
	for (const image of doc.querySelectorAll('img[alt]')) {
		if (found.size >= MOST_FOUND) break;
		if (image.alt.toLowerCase().includes(asked)) found.add(image);
	}
	return [...found];
};

const overviewOf = (doc) => ({
	head: [
		...doc.head.querySelectorAll(
			'meta[name="description"], meta[property^="og:"], link[rel~="icon"]',
		),
	]
		.slice(0, 10)
		.map(describe),
	template: [...doc.body.classList]
		.filter((name) =>
			/^(home|blog|archive|single|page-id-|page-template|wp-theme-)/.test(name),
		)
		.join(' '),
	areas: ['header', 'main', 'footer']
		.map((tag) => doc.querySelector(tag))
		.filter(Boolean)
		.map(describe),
});

export const readPage = ({ selector, words } = {}) => {
	const doc = siteFrame()?.contentDocument;
	if (!doc?.body) {
		return Promise.resolve({ refused: true, code: 'no-site-frame' });
	}
	const page = { title: doc.title, url: doc.location.href };
	const asked = squeezed(words, WORDS_LENGTH).toLowerCase();
	if (!selector && !asked) {
		return Promise.resolve({ ...page, ...overviewOf(doc) });
	}
	let found;
	try {
		found = selector
			? [...doc.querySelectorAll(selector)]
			: withWords(doc, asked);
	} catch {
		return Promise.resolve({
			...page,
			error: `${selector} is not a CSS selector.`,
		});
	}
	const matching =
		selector && asked
			? found.filter((element) =>
					squeezed(
						element.textContent || element.getAttribute('alt'),
						CONTENT_LENGTH,
					)
						.toLowerCase()
						.includes(asked),
				)
			: found;
	return Promise.resolve({
		...page,
		count: matching.length,
		found: matching.slice(0, MOST_FOUND).map(describe),
	});
};

const textOf = (raw) =>
	squeezed(
		new DOMParser().parseFromString(
			raw.replace(/<!--[\s\S]*?-->/g, ' '),
			'text/html',
		).body.textContent,
		CONTENT_LENGTH,
	);

const linksIn = (raw) =>
	[...raw.matchAll(/<!-- wp:navigation-link (\{.*?\}) \/-->/g)].flatMap(
		([, json]) => {
			try {
				const { label, url } = JSON.parse(json);
				return [{ label: squeezed(label, WORDS_LENGTH), url }];
			} catch {
				return [];
			}
		},
	);

const contentOf = (raw = '') => {
	const blocks = {};
	for (const [, name] of raw.matchAll(
		/<!-- wp:([a-z0-9-]+(?:\/[a-z0-9-]+)?)/g,
	)) {
		const type = name.includes('/') ? name : `core/${name}`;
		blocks[type] = (blocks[type] ?? 0) + 1;
	}
	const parts = [
		...raw.matchAll(/<!-- wp:template-part \{[^}]*"slug":"([^"]+)"/g),
	].map(([, slug]) => slug);
	const links = linksIn(raw);
	return {
		words: textOf(raw),
		blocks,
		...(parts.length && { parts }),
		...(links.length && { links }),
	};
};

const titleOf = (title) =>
	typeof title === 'string' ? title : (title?.raw ?? title?.rendered ?? '');

const listed = ({
	id,
	title,
	status,
	slug,
	link,
	template,
	area,
	source,
	featured_media: featured,
}) => ({
	id,
	title: titleOf(title),
	...(status && { status }),
	...(slug && { slug }),
	...(link && { link }),
	...(template && { template }),
	...(area && { area }),
	...(source && { source }),
	...(featured !== undefined && { featuredImage: featured || 'none' }),
});

// A model-written id in the path could add `?_method=POST` and turn this read into a write.
const ID_SHAPES = {
	templates: /^[\w.-]+\/\/[\w-]+$/,
	'template-parts': /^[\w.-]+\/\/[\w-]+$/,
};
const validId = (route, id) => (ID_SHAPES[route] ?? /^\d+$/).test(String(id));

const listOrOne = async (route, { search, id }) => {
	if (id) {
		if (!validId(route, id)) return { failed: true, code: 'invalid-id' };
		const one = await apiFetch({
			path: addQueryArgs(`/wp/v2/${route}/${id}`, { context: 'edit' }),
		});
		return { ...listed(one), ...contentOf(one.content?.raw) };
	}
	const all = await apiFetch({
		path: addQueryArgs(`/wp/v2/${route}`, {
			context: 'edit',
			per_page: MOST_LISTED,
			...(search && { search }),
			_fields: FIELDS,
		}),
	});
	return { items: all.map(listed) };
};

const userStyles = async () => {
	const [theme] = await apiFetch({
		path: '/wp/v2/themes?status=active&_fields=stylesheet,_links',
	});
	const href = theme?._links?.['wp:user-global-styles']?.[0]?.href;
	if (!href) return { theme: theme?.stylesheet, styles: '{}' };
	const own = await apiFetch({ url: addQueryArgs(href, { context: 'edit' }) });
	return {
		theme: theme.stylesheet,
		styles: JSON.stringify(own.styles ?? {}).slice(0, CONTENT_LENGTH),
		settings: JSON.stringify(own.settings ?? {}).slice(0, CONTENT_LENGTH),
	};
};

const mediaOf = async ({ search }) => {
	const all = await apiFetch({
		path: addQueryArgs('/wp/v2/media', {
			per_page: MOST_MEDIA,
			...(search && { search }),
			_fields: 'id,title,alt_text,source_url,mime_type,media_details',
		}),
	});
	return {
		items: all.map((item) => ({
			id: item.id,
			title: titleOf(item.title),
			alt: item.alt_text,
			url: item.source_url,
			type: item.mime_type,
			...(item.media_details?.width && {
				size: `${item.media_details.width}x${item.media_details.height}`,
			}),
		})),
	};
};

const KINDS = {
	settings: async () => {
		const settings = await apiFetch({ path: '/wp/v2/settings' });
		return Object.fromEntries(
			SETTINGS.filter((name) => name in settings).map((name) => [
				name,
				settings[name],
			]),
		);
	},
	pages: (input) => listOrOne('pages', input),
	posts: (input) => listOrOne('posts', input),
	templates: (input) => listOrOne('templates', input),
	'template-parts': (input) => listOrOne('template-parts', input),
	menus: (input) => listOrOne('navigation', input),
	media: mediaOf,
	styles: userStyles,
	plugins: async () => ({
		items: await apiFetch({
			path: '/wp/v2/plugins?_fields=plugin,name,status,version',
		}),
	}),
};

export const readWp = async ({ what, search, id } = {}) => {
	const read = KINDS[what];
	if (!read) return { what, error: `Nothing is read as ${what}.` };
	try {
		return { what, ...(await read({ search, id })) };
	} catch (error) {
		return { what, failed: true, code: error?.code ?? 'failed' };
	}
};
