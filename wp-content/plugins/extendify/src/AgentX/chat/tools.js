import { CARDS } from '@agentx/chat/cards';
import { GUTTER } from '@agentx/chat/gutter';
import { INLINE } from '@agentx/chat/inline';
import { afterInstall } from '@agentx/chat/plugin-nudges';
import { abilityOf, asks, readOnly, runAbility } from '@agentx/lib/abilities';
import { BLOCK, centerBlock } from '@agentx/lib/block-box';
import { readRules, tryStyle } from '@agentx/lib/css-rules';
import { readChanges } from '@agentx/lib/draft';
import { editBlocks } from '@agentx/lib/edit-blocks';
import { leavesShell, pageUrl } from '@agentx/lib/follow-site';
import { lookUp } from '@agentx/lib/lookups';
import {
	outline,
	pageParts,
	pageSections,
	pageWords,
	readBlock,
	readBlocks,
} from '@agentx/lib/outline';
import { expectAgentMove } from '@agentx/lib/page-in-view';
import {
	agentPage,
	changeMadePageStatus,
	checkPages,
	createPage,
	createPost,
	previewable,
	readTrash,
	renamePage,
	restorePage,
} from '@agentx/lib/pages';
import { blockById, containerOf, focusBlock } from '@agentx/lib/pick-block';
import { canInstall, installPlugin, searchPlugins } from '@agentx/lib/plugins';
import { readPage, readWp } from '@agentx/lib/read-anything';
import { readWebsite } from '@agentx/lib/read-website';
import { replaceText } from '@agentx/lib/replace-text';
import { readDesign, readStyle, restyleSite } from '@agentx/lib/restyle';
import { revertChange } from '@agentx/lib/revert-change';
import { saveSetting } from '@agentx/lib/settings';
import { siteColors } from '@agentx/lib/site-colors';
import { currentImage } from '@agentx/lib/site-images';
import { useBookingsGuideStore } from '@agentx/state/bookings-guide';
import {
	requestTurn,
	revisePlan,
	showPlan,
	usePlanStore,
} from '@agentx/state/plan';
import { useSelectionStore } from '@agentx/state/selection';
import { useSettingsStore } from '@agentx/state/settings';
import { useStoreGuideStore } from '@agentx/state/store-guide';
import apiFetch from '@wordpress/api-fetch';
import { decodeEntities } from '@wordpress/html-entities';
import { addQueryArgs } from '@wordpress/url';

const { leaveUrls = [] } = window.extAgentXData ?? {};
// A page that hasn't loaded by then still counts as shown.
const SHOW_MS = 15000;

const siteFrame = () => document.getElementById('extendify-agentx-site');

const loaded = (frame) =>
	new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			frame.removeEventListener('load', done);
			resolve();
		};
		const timer = setTimeout(done, SHOW_MS);
		frame.addEventListener('load', done);
	});

const currentPage = () => {
	const frame = siteFrame();
	try {
		return {
			title: frame.contentDocument.title,
			url: pageUrl(frame.contentWindow.location.href),
		};
	} catch {
		return { title: document.title, url: pageUrl(window.location.href) };
	}
};

// A REST address loads as the admin, and `_method` with a nonce turns that GET into a write.
const REST_ARGS = ['rest_route', '_method', '_wpnonce'];
// PHP drops leading spaces, stops at a NUL or `[`, and reads ` ` or `.` as `_`.
const phpName = (name) =>
	name.replace(/^ +/, '').split(/[\0[]/)[0].replace(/[ .]/g, '_');
const decodedPath = (page) => {
	try {
		return decodeURIComponent(page.pathname);
	} catch {
		return page.pathname;
	}
};
const restAddress = (page) =>
	decodedPath(page).includes('/wp-json/') ||
	[...page.searchParams.keys()].some((name) =>
		REST_ARGS.includes(phpName(name)),
	);

const listOf = (type) =>
	addQueryArgs(`/wp/v2/${type}`, {
		per_page: 100,
		status: 'publish,draft,pending,private,future',
		_fields: 'title,link,status',
	});

const listed = ({ title, link, status }) => ({
	title: decodeEntities(title.rendered),
	url: previewable(link, status),
	status,
});

// A frame that left the site has no page of its own to list.
const pageBlocks = ({ kind } = {}) => {
	const doc = siteFrame()?.contentDocument;
	if (kind === 'words') return { words: doc ? pageWords(doc) : [] };
	if (kind === 'several') return { sections: doc ? pageSections(doc) : [] };
	if (kind === 'block' || kind === 'picture') {
		return { parts: doc ? pageParts(doc, kind) : [] };
	}
	return { blocks: doc ? outline(doc) : [] };
};

// Centered, not picked: a chip for the agent's own find would steer every later message.
// The page outline cuts blocks short, so the agent edits from this copy.
const selectFound = ({ id }) => {
	const doc = siteFrame()?.contentDocument;
	const element = doc ? blockById(doc, id) : null;
	if (!element) return { refused: true, code: 'not_found' };
	focusBlock(containerOf(element).getAttribute(BLOCK));
	centerBlock(element);
	const { focus } = useSelectionStore.getState();
	return { selected: focus.id, selection: { id: focus.id, html: focus.html } };
};

const drawPlan = (input, { toolCallId }) => {
	const running = usePlanStore.getState().plan?.toolCallId;
	// A rewrite that lands after its plan ended belongs to nothing that runs.
	if (input.revises) {
		if (input.revises === running) revisePlan(input);
	} else showPlan(toolCallId, input);
	return { shown: true };
};

// The tools the plugin runs; the backend has their descriptions and schemas.
const pluginTools = {
	// Its card waits on nothing, so the call ends at once.
	'adjust-colors': () => Promise.resolve({ shown: true }),
	'read-site': async () => {
		const [site, pages, posts, logo, icon] = await Promise.all([
			apiFetch({ path: '/?_fields=name,description' }),
			apiFetch({ path: listOf('pages') }),
			// A site can take posts out of the REST API, and pages still matter.
			apiFetch({ path: listOf('posts') }).catch(() => []),
			currentImage('logo').catch(() => null),
			currentImage('icon').catch(() => null),
		]);
		const short = (image) => image && { id: image.id, url: image.url };
		return {
			title: decodeEntities(site.name),
			tagline: decodeEntities(site.description),
			logo: short(logo),
			icon: short(icon),
			pages: pages.map(listed),
			posts: posts.map(listed),
			currentPage: currentPage(),
		};
	},
	'read-colors': async (input) =>
		siteColors(siteFrame()?.contentDocument, input),
	'read-design': readDesign,
	'read-style': readStyle,
	'restyle-site': restyleSite,
	'show-page': async ({ url }) => {
		const frame = siteFrame();
		if (!frame) return { shown: false, reason: 'The site is not on screen.' };
		let page;
		try {
			page = new URL(url, window.location.origin);
		} catch {
			return { shown: false, reason: 'That is not a page address.' };
		}
		if (
			page.origin !== window.location.origin ||
			leavesShell(page, leaveUrls) ||
			restAddress(page)
		) {
			return { shown: false, reason: "Only the site's own pages show here." };
		}
		const inAgent = agentPage(page.href);
		if (!inAgent) {
			return { shown: false, reason: "Only the site's own pages show here." };
		}

		const arrived = loaded(frame);
		expectAgentMove();
		frame.contentWindow.location.assign(inAgent);
		await arrived;
		return { shown: true };
	},
	// One message's settings, like comments on new and on published posts, are one Undo.
	// The language changes the whole dashboard, so it saves only from its confirm card.
	'update-setting': ({ setting, value }) =>
		setting === 'language'
			? Promise.resolve({
					refused: 'The language changes only through confirm-language.',
				})
			: saveSetting(setting, value, { turn: requestTurn() }),
	'update-site-visibility': ({ visibility }) =>
		saveSetting('visibility', visibility, { turn: requestTurn() }),
	'update-search-indexing': ({ indexing }) =>
		saveSetting('indexing', indexing, { turn: requestTurn() }),
	'update-canvas': ({ canvas }) =>
		saveSetting('canvas', canvas ?? null, { turn: requestTurn() }),
	'create-page': createPage,
	'create-post': createPost,
	'set-page-status': changeMadePageStatus,
	'rename-page': renamePage,
	'read-trash': readTrash,
	'check-pages': checkPages,
	'restore-page': restorePage,
	'search-plugins': searchPlugins,
	'install-plugin': async (input) => {
		const installed = await installPlugin(input);
		await afterInstall(installed).catch(() => {});
		return installed;
	},
	'look-up': lookUp,
	'find-text': ({ text, phones }) =>
		apiFetch({
			path: addQueryArgs(
				'/extendify/v1/agentx/find-text',
				phones ? { phones: 1 } : { text },
			),
		}),
	'edit-blocks': (input) => editBlocks({ ...input, turn: requestTurn() }),
	'read-changes': ({ ids = [] }) => readChanges(ids),
	'revert-change': revertChange,
	'replace-text': (input) => replaceText({ ...input, turn: requestTurn() }),
	'find-block': async (input) => pageBlocks(input),
	'read-blocks': (input) => {
		const doc = siteFrame()?.contentDocument;
		return Promise.resolve({ blocks: doc ? readBlocks(doc, input) : [] });
	},
	'read-rules': (input) =>
		Promise.resolve(readRules(siteFrame()?.contentDocument, input)),
	'try-style': (input) =>
		Promise.resolve(tryStyle(siteFrame()?.contentDocument, input)),
	'read-block': ({ id }) => {
		const doc = siteFrame()?.contentDocument;
		return Promise.resolve(
			(doc && readBlock(doc, id)) ?? { refused: true, code: 'not_found' },
		);
	},
	'read-website': readWebsite,
	'read-page': readPage,
	'read-wp': readWp,
	'select-block': async (input) => selectFound(input),
	'show-plan': async (input, call) => drawPlan(input, call),
	'store-guide': () => {
		useStoreGuideStore.setState({ opening: true });
		return Promise.resolve({ opened: true });
	},
	'bookings-guide': () => {
		useBookingsGuideStore.setState({ opening: true });
		return Promise.resolve({ opened: true });
	},
};

// A partner who turned a feature off gets no tool for it.
const offered = (setting) => setting in useSettingsStore.getState();

// The plugin draws these from the backend's call, so it lists them too.
const DRAWN = [
	...Object.keys(CARDS),
	...Object.keys(GUTTER),
	...Object.keys(INLINE),
];

const INSTALLS = ['install-plugin', 'choose-plugin'];

// Without the rights or a direct filesystem, the agent recommends a plugin in words only.
const listing = (name) =>
	INSTALLS.includes(name) && !canInstall()
		? { name, unavailable: { code: 'no-install', kind: 'cant' } }
		: { name };

const inSiteFrame = (name) =>
	siteFrame()
		? { name }
		: { name, unavailable: { code: 'no-site-frame', kind: 'not-here' } };

export const listedTools = () => [
	{ name: 'read-site' },
	{ name: 'read-colors' },
	inSiteFrame('read-design'),
	inSiteFrame('read-style'),
	inSiteFrame('show-page'),
	inSiteFrame('edit-blocks'),
	// Names an edit-blocks op this build runs; a build without it refuses the whole edit.
	inSiteFrame('remove-image'),
	{ name: 'read-changes' },
	{ name: 'read-history' },
	{ name: 'find-text' },
	inSiteFrame('revert-change'),
	inSiteFrame('replace-text'),
	inSiteFrame('find-block'),
	inSiteFrame('read-blocks'),
	inSiteFrame('read-block'),
	inSiteFrame('read-rules'),
	inSiteFrame('try-style'),
	{ name: 'read-website' },
	inSiteFrame('read-page'),
	{ name: 'read-wp' },
	inSiteFrame('select-block'),
	inSiteFrame('confirm-block'),
	{ name: 'update-setting' },
	{ name: 'set-page-status' },
	{ name: 'rename-page' },
	{ name: 'read-trash' },
	{ name: 'check-pages' },
	{ name: 'restore-page' },
	...(offered('visibility') ? [{ name: 'update-site-visibility' }] : []),
	...(offered('indexing') ? [{ name: 'update-search-indexing' }] : []),
	// Only while an effect shows, so nothing routes to one the site doesn't have.
	...(useSettingsStore.getState().canvas ? [{ name: 'update-canvas' }] : []),
	{ name: 'search-plugins' },
	listing('install-plugin'),
	{ name: 'look-up' },
	{ name: 'create-page' },
	{ name: 'create-post' },
	...(useStoreGuideStore.getState().available ? [{ name: 'store-guide' }] : []),
	...(useBookingsGuideStore.getState().available
		? [{ name: 'bookings-guide' }]
		: []),
	// Parked for the Site Guide, so no workflow can open it.
	...DRAWN.filter((name) => name !== 'choose-layout')
		// It needs the site frame, so inSiteFrame lists it.
		.filter((name) => name !== 'confirm-block')
		.map(listing),
];

// An ability that asks waits in the gutter; a lost one still runs, to report it's gone.
export const runsHere = (name) =>
	name in pluginTools || (abilityOf(name) !== null && !asks(abilityOf(name)));

// Its answer comes from the user, in the gutter.
export const isCard = (name) =>
	name in CARDS ||
	name in GUTTER ||
	(abilityOf(name) !== null && asks(abilityOf(name)));

export const runTool = (name, input, call) =>
	name in pluginTools
		? pluginTools[name](input, call)
		: runAbility(abilityOf(name), input);

// The agent reads these results to go on: what it looked up, or the user's own words.
export const readsBack = (name, output) =>
	[
		'read-site',
		'read-colors',
		'read-design',
		'read-style',
		'restyle-site',
		'read-trash',
		'check-pages',
		'choose-page',
		'choose-many',
		'find-block',
		'read-blocks',
		'read-block',
		'read-rules',
		'try-style',
		'read-website',
		'read-page',
		'read-wp',
		'read-changes',
		'select-block',
		'ask-question',
		'confirm-block',
		'ask-detailed-question',
		'ask-form',
		'search-plugins',
		'look-up',
		'find-text',
	].includes(name) ||
	(name === 'choose-plugin' && output?.answer !== undefined) ||
	// Other numbers a phone change left on the site go back to be checked and offered.
	(name === 'replace-text' && output?.others?.length > 0) ||
	(name === 'edit-blocks' && output?.confirm !== undefined) ||
	(abilityOf(name) !== null && readOnly(abilityOf(name)));
