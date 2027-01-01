import {
	addPluginMessage,
	conversation,
	nudgedOf,
	pendingCard,
	quiet,
	runOf,
} from '@agentx/chat/conversation';
import { PLANS } from '@agentx/chat/proactive';
import { allSuggestions } from '@agentx/chat/suggestions';
import { abilityNamed, runAbility } from '@agentx/lib/abilities';
import { watchImagifyKey } from '@agentx/lib/imagify-key';
import { imagifyQuotaNote } from '@agentx/lib/imagify-quota';
import {
	markNudgeShown,
	rankNudges,
	readHistory,
	WEIGHT,
	weighed,
} from '@agentx/lib/nudges';
import {
	BOOKINGS_NUDGE,
	onShop,
	STORE_NUDGE,
	siteFacts,
} from '@agentx/lib/outstanding';
import { pageInView } from '@agentx/lib/page-in-view';
import { activePlugin, setupOf } from '@agentx/lib/plugins';
import { track } from '@agentx/lib/track';
import { holdNudges, showNudge, useNudgeStore } from '@agentx/state/nudges';
import { useRunStore } from '@agentx/state/run';
import apiFetch from '@wordpress/api-fetch';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { generateId } from 'ai';

const PACED = ['backoff:30-30', 'spaced:plugin,14'];

const LARGE_IMAGE_BYTES = 1_000_000;

const STATUS = 'imagify/get-media-status';
const ACCOUNT = 'imagify/get-account';
const IMAGIFY_SETTINGS = `${window.extSharedData?.adminUrl ?? '/wp-admin/'}options-general.php?page=imagify`;
// Imagify optimizes an upload on its own a few seconds after it lands.
const OPTIMIZE_POLL_MS = 3000;
const OPTIMIZE_WAIT_MS = 60000;

const LARGE_IMAGE = {
	id: 'large-image',
	introduced: true,
	placeholder: 'install-imagify',
	inline: 'image-size',
	gutter: null,
	when: PACED,
};

const proactive = (data) => ({
	id: generateId(),
	role: 'assistant',
	parts: [{ type: 'data-proactive', data }],
});

const PHONE = 'guide-phone';
const EXPLORE = 'guide-explore';

const ATTENTION = () =>
	// translators: Said by the AI Agent right after the user finishes setting up the website or its store, leading into a card that asks about the next thing to do.
	__('By the way, I think this needs your attention.', 'extendify-local');

// A card the plugin brings up itself; its rules keep it out of the list, and none goes under a guide still open.
// The gutter part has no line above it, so its own sentence says why and asks.
const nudgeOf = (
	{ id, lead, note, ask, icon, text, button, details },
	when,
) => ({
	id,
	introduced: true,
	lead,
	placeholder: { id, text, type: 'placeholder', slot: 'placeholder', details },
	inline: {
		id,
		text,
		type: 'action',
		slot: 'inline',
		card: { text: note, icon, button },
		details,
	},
	gutter: ask
		? {
				id,
				text,
				type: 'action',
				slot: 'gutter',
				card: { text: ask, icon, button },
				details,
			}
		: null,
	when: ['missing:guide-open', ...when],
});

const STORE_NEXT = () =>
	// translators: Said by the AI Agent right after the user finishes setting up their website, leading into a card that offers to set up their WooCommerce store.
	__('Next we should focus on setting up WooCommerce.', 'extendify-local');

const storeNudge = (lead) =>
	nudgeOf(
		{
			id: STORE_NUDGE,
			lead,
			// translators: Asked on the AI Agent's card on a website that sells with WooCommerce and whose store isn't set up yet, over a button that opens the store setup.
			note: __('Do you want to set up your store?', 'extendify-local'),
			// translators: On the AI Agent's card above its chat box, brought up on its own on a website whose WooCommerce store isn't set up yet, over Not now and a button that opens the store setup.
			ask: __(
				'Your store isn’t set up yet. Want to set it up now?',
				'extendify-local',
			),
			icon: 'store',
			// translators: Sent for the user in the AI Agent's chat when they press Set up your store on its card; it opens the store setup guide.
			text: __('Set up my store', 'extendify-local'),
			// translators: Button on the AI Agent's card on a website whose store isn't set up yet, that opens the store setup guide.
			button: __('Set up store', 'extendify-local'),
			details: { storeGuide: true },
		},
		['missing:store', 'previously-interacted:7'],
	);

const BOOKINGS_NEXT = () =>
	// translators: Said by the AI Agent right after the user finishes setting up their website or its store, leading into a card that offers to set up bookings with the SimplyBook plugin.
	__('Next we should focus on setting up SimplyBook.', 'extendify-local');

const bookingsNudge = (lead) =>
	nudgeOf(
		{
			id: BOOKINGS_NUDGE,
			lead,
			// translators: Asked on the AI Agent's card on a website that takes bookings with SimplyBook and whose bookings aren't set up yet, over a button that opens the bookings setup.
			note: __('Do you want to set up your bookings?', 'extendify-local'),
			// translators: On the AI Agent's card above its chat box, brought up on its own on a website whose SimplyBook bookings aren't set up yet, over Not now and a button that opens the bookings setup.
			ask: __(
				'Your bookings aren’t set up yet. Want to set them up now?',
				'extendify-local',
			),
			icon: 'calendar',
			// translators: Sent for the user in the AI Agent's chat when they press Set up bookings on its card; it opens the bookings setup guide.
			text: __('Set up my bookings', 'extendify-local'),
			// translators: Button on the AI Agent's card on a website whose SimplyBook bookings aren't set up yet, that opens the bookings setup guide.
			button: __('Set up bookings', 'extendify-local'),
			details: { bookingsGuide: true },
		},
		['missing:bookings', 'has:store-settled', 'previously-interacted:7'],
	);

const phoneNudge = (lead) =>
	nudgeOf(
		{
			id: PHONE,
			lead,
			// translators: Asked on the AI Agent's card after the user finishes setting up the website or its store, when the website still shows the placeholder phone number it was built with, over a button to change it.
			note: __(
				'Do you want to update your phone number next?',
				'extendify-local',
			),
			icon: 'phone',
			// translators: A request the user can send the AI Agent with one click when it welcomes them back; the website still shows the placeholder phone number it was built with.
			text: __('Update my phone number', 'extendify-local'),
			// translators: Button on the AI Agent's card, after the user finishes setting up the website or its store, that asks the agent to change the placeholder phone number.
			button: __('Update phone number', 'extendify-local'),
			details: {},
		},
		['has:sample-phone', 'previously-interacted:7'],
	);

const exploreNudge = () =>
	nudgeOf(
		{
			id: EXPLORE,
			// translators: Said by the AI Agent right after the user finishes setting up a new website, leading into a card that offers the list of what it can do.
			lead: __('There’s more I can help you with.', 'extendify-local'),
			// translators: Asked on the AI Agent's card right after the user finishes setting up a new website, over a button that shows the list of things it can do.
			note: __('Do you want to see what I can do next?', 'extendify-local'),
			icon: 'rocket',
			// translators: A request written as the user to the AI Agent, to see the list of things it can do. Shown as the chat box's placeholder when nothing else fits; Tab opens the list. Keep it short.
			text: __('Show me what you can do', 'extendify-local'),
			// translators: Button on the AI Agent's card, after the user finishes setting up the website, that shows the list of things it can do.
			button: __('Show me what you can do', 'extendify-local'),
			details: { sheet: 'commands' },
		},
		['never-shown', 'previously-called-days:0'],
	);

// The sources that fill the list besides a reply, each with the weight it gives.
const afterGuide = () =>
	weighed(
		[
			storeNudge(STORE_NEXT()),
			bookingsNudge(BOOKINGS_NEXT()),
			phoneNudge(ATTENTION()),
			exploreNudge(),
		],
		WEIGHT.after,
	);

const afterStore = () =>
	weighed(
		[bookingsNudge(BOOKINGS_NEXT()), phoneNudge(ATTENTION()), exploreNudge()],
		WEIGHT.after,
	);

const afterBookings = () =>
	weighed([phoneNudge(ATTENTION()), exploreNudge()], WEIGHT.after);

export const afterPhone = () =>
	readHistory()[PHONE]?.calledAt ? weighed([exploreNudge()], WEIGHT.after) : [];

export const onPage = (page) =>
	onShop(page) ? weighed([storeNudge()], WEIGHT.page) : [];

const topOf = (entries, { now = Date.now(), facts = {}, suggestions } = {}) =>
	rankNudges(entries, {
		suggestions,
		context: {
			history: readHistory(),
			facts: { ...siteFacts(), ...facts },
			now,
		},
	})[0] ?? null;

const sayFinished = async (line, alone, next) => {
	const message = {
		id: generateId(),
		role: 'assistant',
		parts: [
			{ type: 'text', text: next ? line : alone },
			...(next
				? [{ type: 'data-nudge', data: { id: next.id, lead: next.lead } }]
				: []),
		],
	};
	if (next) showNudge(message.id, next, { at: 'end' });
	if (!(await addPluginMessage(message)) || !next) return;
	markNudgeShown(next);
};

export const guideFinished = () =>
	sayFinished(
		// translators: Said by the AI Agent right after the user finishes the setup steps it shows on a new website, before a card that asks about the next thing to do.
		__('You’ve finished setting up your website.', 'extendify-local'),
		// translators: Said by the AI Agent right after the user finishes the setup steps it shows on a new website, when nothing else is due.
		__(
			'You’ve finished setting up your website. If you need anything, just let me know.',
			'extendify-local',
		),
		topOf([...afterGuide(), ...onPage(pageInView())]),
	);

export const storeFinished = () =>
	sayFinished(
		// translators: Said by the AI Agent right after the user finishes its WooCommerce store setup steps, before a card that asks about the next thing to do.
		__('You’ve finished setting up your store.', 'extendify-local'),
		// translators: Said by the AI Agent right after the user finishes its WooCommerce store setup steps, when nothing else is due.
		__(
			'You’ve finished setting up your store. If you need anything, just let me know.',
			'extendify-local',
		),
		topOf(afterStore()),
	);

// Turning the store card down settles the store, which was all that held bookings back.
export const storeTurnedDown = async () => {
	const next = topOf(weighed([bookingsNudge(BOOKINGS_NEXT())], WEIGHT.after));
	if (!next) return;
	const message = {
		id: generateId(),
		role: 'assistant',
		parts: [{ type: 'data-nudge', data: { id: next.id, lead: next.lead } }],
	};
	showNudge(message.id, next, { at: 'end' });
	if (await addPluginMessage(message)) markNudgeShown(next);
};

export const bookingsFinished = () =>
	sayFinished(
		// translators: Said by the AI Agent right after the user finishes its SimplyBook bookings setup steps, before a card that asks about the next thing to do.
		__('You’ve finished setting up bookings.', 'extendify-local'),
		// translators: Said by the AI Agent right after the user finishes its SimplyBook bookings setup steps, when nothing else is due.
		__(
			'You’ve finished setting up bookings. If you need anything, just let me know.',
			'extendify-local',
		),
		topOf(afterBookings()),
	);

// Opening the agent on a page, or moving to one, brings up only that page's nudge.
export const pageNudge = (page, { now, guideOpen = false } = {}) =>
	topOf(onPage(page), { now, facts: { 'guide-open': guideOpen } });

export const bringUp = (nudge, messageId, { now = Date.now() } = {}) => {
	if (!nudge?.gutter || !messageId) return;
	showNudge(messageId, nudge, { at: 'up' });
	markNudgeShown(nudge, { now });
};

export const proactiveInstall = ({ id }) =>
	id === 'slow-site'
		? (allSuggestions({ largeImage: true }).find(
				(suggestion) => suggestion.id === 'install-imagify',
			) ?? null)
		: null;

const usedUp = (quota) => Boolean(quota?.free) && quota.percent >= 100;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const optimizedOf = (id) =>
	apiFetch({
		path: addQueryArgs('/extendify/v1/agentx/media/optimized', { id }),
	}).catch(() => null);

const settledStatus = async (id, { wait }) => {
	for (let waited = 0; waited <= OPTIMIZE_WAIT_MS; waited += OPTIMIZE_POLL_MS) {
		const answer = await runAbility(STATUS, { media_id: id }).catch(() => null);
		if (['success', 'error'].includes(answer?.status)) return answer.status;
		await wait(OPTIMIZE_POLL_MS);
	}
	return null;
};

// The quota can run out between daily reads, and the bell reads the page's facts.
const quotaNow = async () => {
	const quota = await apiFetch({
		path: '/extendify/v1/agentx/imagify-quota',
		method: 'POST',
	}).catch(() => null);
	if (quota) window.extAgentXData.facts['imagify-quota'] = quota;
	return quota;
};

const linkCard = (
	{ id, note, icon, button, url, newTab, inFrame },
	when = [],
) => ({
	id,
	introduced: true,
	placeholder: null,
	inline: {
		id,
		text: button,
		type: 'action',
		slot: 'inline',
		card: { text: note, icon, button, newTab },
		details: { url, inFrame },
	},
	gutter: null,
	when,
});

// Once a day at most, though every image added meanwhile goes unoptimized.
const imagifyOut = () =>
	linkCard(
		{
			id: 'imagify-out',
			// translators: Asked on the AI Agent's card under its reply, after a new image went unoptimized because the Imagify plugin's free monthly allowance is used up, over a button that opens Imagify's prices.
			note: __('Do you want to see Imagify’s plans?', 'extendify-local'),
			icon: 'image',
			// translators: Button on the AI Agent's card, after a new image went unoptimized because the Imagify plugin's free monthly allowance is used up: opens Imagify's prices.
			button: __('See plans', 'extendify-local'),
			url: PLANS,
		},
		['spaced:imagify-out,1', 'previously-dismissed:7'],
	);

// Imagify optimizes nothing until it has an API key; its settings page gets a free one.
const imagifyKey = () =>
	linkCard({
		id: 'imagify-key',
		// translators: Asked on the AI Agent's card under its reply, right after it installed the Imagify plugin, which can't optimize images until it has an API key, over a button that opens Imagify's settings.
		note: __(
			'Do you want to add your Imagify API key next?',
			'extendify-local',
		),
		icon: 'image',
		// translators: Button on the AI Agent's card, right after it installed the Imagify plugin, which can't optimize images until it has an API key: opens Imagify's settings to add one.
		button: __('Add API key', 'extendify-local'),
		url: IMAGIFY_SETTINGS,
	});

const optimizeImages = () =>
	nudgeOf(
		{
			id: 'imagify-optimize',
			// translators: Asked on the AI Agent's card under its reply, right after it installed the Imagify plugin, over a button that asks the agent to optimize the images already on the website.
			note: __('Do you want to optimize your images next?', 'extendify-local'),
			// translators: Asked on the AI Agent's card above the chat box, when the user comes back with an Imagify API key in place, over a button that asks the agent to optimize the images already on the website.
			ask: __(
				'Imagify is ready now. Want me to optimize the images already on your site?',
				'extendify-local',
			),
			icon: 'image',
			// translators: Sent for the user in the AI Agent's chat when they press Optimize images on its card, right after it installed the Imagify plugin.
			text: __('Optimize my images', 'extendify-local'),
			// translators: Button on the AI Agent's card, right after it installed the Imagify plugin, that asks the agent to optimize the images already on the website.
			button: __('Optimize images', 'extendify-local'),
			details: {},
		},
		[],
	);

const pluginSetup = ({ name, url }) =>
	linkCard({
		id: 'plugin-setup',
		note: sprintf(
			// translators: %s is the name of a WordPress plugin. Asked on the AI Agent's card under its reply, right after it installed the plugin or found it already active, over a button that opens the plugin's setup page.
			__('Do you want to set up %s next?', 'extendify-local'),
			name,
		),
		icon: 'plug',
		// translators: Button on the AI Agent's card, right after it installed a plugin or found it already active: opens that plugin's setup page in a new tab.
		button: __('Go to settings', 'extendify-local'),
		url,
		newTab: true,
	});

const translatedSite = ({ name, url }) =>
	linkCard({
		id: 'translated-site',
		note: sprintf(
			// translators: %s is the name of a language, in that language, like Español. Asked on the AI Agent's card under its reply, right after it added that language to the website with the Weglot plugin, over a button that opens the translated website.
			__('Do you want to see your site in %s?', 'extendify-local'),
			name,
		),
		icon: 'browser',
		// translators: Button on the AI Agent's card, right after it added a language to the website with the Weglot plugin: shows the translated website beside the chat.
		button: __('View translation', 'extendify-local'),
		url,
		inFrame: true,
	});

export const afterLanguage = async (language) => {
	const home = await apiFetch({
		path: addQueryArgs('/extendify/v1/agentx/translated-home', { language }),
	}).catch(() => null);
	if (!home?.url) return;
	holdNudges([{ nudge: translatedSite(home), weight: WEIGHT.after }]);
};

const afterImagify = async () => {
	const keyed = abilityNamed(ACCOUNT)
		? (await runAbility(ACCOUNT, {}).catch(() => null))?.is_api_key_valid ===
			true
		: Boolean(window.extAgentXData?.facts?.['imagify-key']);
	if (!keyed) {
		// Held, the offer would wait for a reply the user has no reason to send.
		watchImagifyKey(() => {
			const last = conversation.messages.at(-1);
			if (last) bringUp(optimizeImages(), last.id);
			else holdNudges([{ nudge: optimizeImages(), weight: WEIGHT.after }]);
		});
	}
	holdNudges([
		{ nudge: keyed ? optimizeImages() : imagifyKey(), weight: WEIGHT.after },
	]);
};

export const afterInstall = async ({ slug, alreadyActive } = {}) => {
	if (slug === 'imagify') {
		if (!alreadyActive) await afterImagify();
		return;
	}
	const setup = setupOf(slug);
	if (setup) holdNudges([{ nudge: pluginSetup(setup), weight: WEIGHT.after }]);
};

// What Imagify did with the image is its result, not a suggestion, so it shows in the chat.
const showOptimized = async ({ before, after }) => {
	track('nudge-shown', { nudge: 'imagify-optimized', slot: 'proactive' });
	await addPluginMessage(proactive({ id: 'imagify-optimized', before, after }));
};

// Nothing runs while a card waits on its answer, yet the agent replies once it has one.
const awaitsAnswer = () =>
	Boolean(pendingCard(conversation.messages)) ||
	useRunStore.getState().answering;

const hold = (entries) => {
	const { held } = useNudgeStore.getState();
	holdNudges(
		entries.filter(
			({ nudge }) => !held.some((had) => had.nudge.id === nudge.id),
		),
	);
};

// Held, a card would wait for the next reply, whatever that reply is about.
const showNow = async (entries, now) => {
	const nudge = topOf(entries, {
		now,
		suggestions: allSuggestions({ largeImage: true }),
	});
	if (!nudge) return;
	// A card alone would not say the image went unoptimized.
	if (nudge.id === 'imagify-out') {
		const shown = await addPluginMessage(
			proactive({ id: 'imagify-out', ...imagifyQuotaNote() }),
		);
		if (shown) markNudgeShown(nudge, { now });
		return;
	}
	const last = nudgedOf(conversation.messages);
	// A proactive message draws its own card, never a pick.
	const drawsPick =
		last?.role === 'assistant' &&
		!last.parts.some(({ type }) => type === 'data-proactive');
	if (!drawsPick) return hold(entries);
	const shown = useNudgeStore.getState().picks[last.id];
	// A chat-box suggestion is no card under the reply, so it stays beside this one.
	if (shown?.inline || shown?.gutter) {
		// The same card held again would show twice.
		if (shown.nudge?.id !== nudge.id) hold(entries);
		return;
	}
	markNudgeShown(nudge, { now });
	showNudge(last.id, nudge, { at: 'end', placeholder: shown?.placeholder });
};

// The day's count predates this upload, which Imagify can't optimize until the month resets.
const countWaiting = (facts) => {
	const { optimized = 0, total = 0 } = facts['imagify-coverage'] ?? {};
	facts['imagify-coverage'] = {
		...facts['imagify-coverage'],
		optimized,
		total: total + 1,
	};
};

// Adding an image is a source: a large one with no Imagify, or Imagify's monthly allowance used up.
const imageEntries = async (image, { wait, now }) => {
	const large =
		image?.size > LARGE_IMAGE_BYTES
			? [{ nudge: LARGE_IMAGE, weight: WEIGHT.after }]
			: [];
	const facts = window.extAgentXData?.facts ?? {};
	if (!image?.id || !facts['imagify-key'] || !activePlugin('imagify')) {
		return large;
	}
	// A pick already in the media library gives Imagify nothing new to optimize.
	if (!image.uploaded) return large;
	if (!abilityNamed(STATUS)) return large;
	const outOfCredits = [
		...large,
		{ nudge: imagifyOut(), weight: WEIGHT.after },
	];
	if (usedUp(facts['imagify-quota'])) {
		countWaiting(facts);
		return outOfCredits;
	}
	const status = await settledStatus(image.id, { wait });
	if (status === 'error') {
		if (!usedUp(await quotaNow())) return large;
		countWaiting(facts);
		// A held card would miss a closing line already asked for.
		await quiet();
		if (awaitsAnswer()) return outOfCredits;
		await showNow(outOfCredits, now);
		return [];
	}
	if (status !== 'success') return large;
	const optimized = await optimizedOf(image.id);
	if (optimized?.after < optimized?.before) await showOptimized(optimized);
	return large;
};

export const afterImage = async (
	image,
	{
		wait = pause,
		working = () => runOf(conversation).working || awaitsAnswer(),
		now = Date.now(),
	} = {},
) => {
	const entries = await imageEntries(image, { wait, now });
	if (!entries.length) return;
	if (!working()) return showNow(entries, now);
	hold(entries);
};
