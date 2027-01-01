import { AdjustColors } from '@agentx/chat/AdjustColors';
import { DesignCard } from '@agentx/chat/DesignCard';
import { LayoutCard } from '@agentx/chat/LayoutCard';
import { OpenPage } from '@agentx/chat/OpenPage';
import { OptimizeCard } from '@agentx/chat/OptimizeCard';
import { DeleteAsk, PageAsk } from '@agentx/chat/PageCard';
import { PlanInline } from '@agentx/chat/PlanPanel';
import { ProductCard } from '@agentx/chat/ProductCard';
import { RestylePlan } from '@agentx/chat/RestylePlan';
import { SwitchedOff } from '@agentx/chat/SwitchedOff';
import {
	abilityOf,
	backupTime,
	fieldTypes,
	foundBackup,
	foundExcludedPath,
	foundProductName,
	foundSwitcher,
	keyedType,
	SWITCHES,
	useBackupsStore,
	useFieldTypesStore,
} from '@agentx/lib/abilities';
import { abilityContext } from '@agentx/lib/ability-context';
import { siteFrame } from '@agentx/lib/block-box';
import {
	useWeglotLanguagesStore,
	weglotLanguages,
} from '@agentx/lib/weglot-languages';
import { __, _x, sprintf } from '@wordpress/i18n';
import { getToolName } from 'ai';

// Only the newest of these stays open; the others fold.
export const FOLDING = ['adjust-design', 'choose-layout', 'adjust-colors'];

// Drawn as nothing, so a reply holding only these still shows the status line.
export const UNSEEN = [
	'what-can-i-do',
	'hand-back',
	'look-at-page',
	'redirect',
];

// Tools whose component stays in the conversation in place of their step, under the reply's text.
export const INLINE = {
	'adjust-design': DesignCard,
	'adjust-colors': AdjustColors,
	'choose-layout': LayoutCard,
	// Its list opens as a sheet, so the reply keeps only its line.
	'what-can-i-do': () => null,
	// Another workflow answers in the same reply, so the misfire shows nothing.
	'hand-back': () => null,
	'look-at-page': () => null,
	redirect: () => null,
	'confirm-page-status': PageAsk,
	'confirm-delete': DeleteAsk,
	'open-page': OpenPage,
	'show-plan': PlanInline,
	'restyle-site': RestylePlan,
};

const ABILITY_CARDS = {
	'woocommerce/product-create': ProductCard,
	'woocommerce/product-update': ProductCard,
	'imagify/optimize-media': OptimizeCard,
};

const productLabels = () => ({
	// translators: Label of the field for a product's name, on the AI Agent's form for adding or changing a WooCommerce product.
	name: _x('Name', 'product', 'extendify-local'),
	// translators: Label of the field for a product's price, on the AI Agent's form for adding or changing a WooCommerce product.
	regular_price: __('Price', 'extendify-local'),
	// translators: Label of the row for a product's picture, on the AI Agent's form for adding or changing a WooCommerce product.
	images: __('Image', 'extendify-local'),
	// translators: Label of the field for a product's discounted price, on the AI Agent's form for adding or changing a WooCommerce product.
	sale_price: __('Sale price', 'extendify-local'),
	// translators: Label of the field for a product's one- or two-sentence summary, on the AI Agent's form for adding or changing a WooCommerce product.
	short_description: __('Short description', 'extendify-local'),
	// translators: Label of the field for a product's full description, on the AI Agent's form for adding or changing a WooCommerce product.
	description: __('Description', 'extendify-local'),
});

const fieldLabels = () => ({
	// translators: Label of the menu on the AI Agent's form for adding a field to a form on the user's website; it picks what kind of field, like Dropdown or Email.
	type: __('Type', 'extendify-local'),
	// translators: Label of the box on the AI Agent's form for adding a field to a form on the user's website; it sets the new field's name shown on the form, like Birthdate.
	label: __('Label', 'extendify-local'),
	// translators: Label of the box on the AI Agent's form for adding a field to a form on the user's website; it sets the short help text shown under the new field.
	description: __('Description', 'extendify-local'),
	// translators: Label of the box on the AI Agent's form for adding a field to a form on the user's website; it sets the faint example text shown inside the new field until a visitor types.
	placeholder: __('Placeholder', 'extendify-local'),
	// translators: Label of the list on the AI Agent's form for adding a field like a dropdown to a form on the user's website; each item is one option a visitor can pick.
	choices: __('Choices', 'extendify-local'),
	// translators: Checkbox on the AI Agent's form for adding a field to a form on the user's website; when checked, a visitor has to fill in the field to send the form.
	required: __('Required', 'extendify-local'),
});

// WPForms Lite's, until the site's own list comes in.
const LITE_TYPES_TAKING = {
	placeholder: ['text', 'textarea', 'email', 'number'],
	choices: ['select', 'radio', 'checkbox'],
};

const typesTaking = (types, key) =>
	types
		? types
				.filter(({ properties = [] }) =>
					properties.some((each) => each.key === key),
				)
				.map(({ type }) => type)
		: LITE_TYPES_TAKING[key];

// A value missing from the list stays as sent, so what shows is what the plugin refuses.
const selectControl = (options, value) => ({
	type: 'select',
	options:
		!value || options.some((each) => each.value === value)
			? options
			: [...options, { value, label: value }],
	value,
});

const typeControl = (types, sent) =>
	selectControl(
		types.map(({ type, label }) => ({ value: type, label })),
		keyedType(sent, types),
	);

// A demo brings its own types, so the card looks the same on any site.
const fieldControls = ({ type }, demo) => {
	const types = demo?.fieldTypes ?? useFieldTypesStore.getState().types;
	if (!types) fieldTypes();
	return {
		...(types && { type: typeControl(types, type) }),
		description: { type: 'text' },
		placeholder: {
			type: 'text',
			when: { type: typesTaking(types, 'placeholder') },
		},
		choices: { type: 'choices', when: { type: typesTaking(types, 'choices') } },
	};
};

const productControls = () => ({ images: { type: 'image' } });

// Weglot's switcher versions list has names only, no labels.
const switcherDesigns = () =>
	Object.entries({
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form.
		default: _x('Default', 'language switcher design', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; the languages open as a list.
		default_dropdown: __('Dropdown', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; it flips between two languages.
		toggle: _x('Toggle', 'language switcher design', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; the languages show in a round bubble.
		bubble: __('Bubble', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; its buttons are slanted.
		skewed: __('Skewed', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; the languages slide open sideways.
		horizontal_expand: __('Horizontal expand', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; the languages slide open downward.
		vertical_expand: __('Vertical expand', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; a short line under the current language.
		underline_edge: __('Underline edge', 'extendify-local'),
		// translators: A design of the language switcher Weglot adds to the user's website, picked on the AI Agent's form; a full-width line under the current language.
		underline_full: __('Underline full', 'extendify-local'),
	}).map(([value, label]) => ({ value, label }));

const designName = (template) =>
	switcherDesigns().find(({ value }) => value === template)?.label ?? template;

// Weglot places a switcher by CSS selector, which the user knows only as part of the page.
const placeOf = (location) => {
	const target = location?.target?.trim();
	if (!target) return 'bottom';
	let found = null;
	try {
		found = siteFrame()?.contentDocument?.querySelector(target);
	} catch {
		// Weglot stores whatever selector it was given, valid or not.
	}
	if (found?.closest('header')) return 'header';
	if (found?.closest('footer')) return 'footer';
	return null;
};

const removeSwitcherAsk = ({ index, version }) => {
	const switcher = foundSwitcher(version, index);
	if (!switcher) return null;
	const name = switcher.name || designName(switcher.template);
	const asks = {
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it removes that switcher, which sits at the bottom of every page.
		bottom: __(
			'Remove the “%s” language switcher from the bottom of the page?',
			'extendify-local',
		),
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it removes that switcher from the website's header.
		header: __(
			'Remove the “%s” language switcher from the header?',
			'extendify-local',
		),
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it removes that switcher from the website's footer.
		footer: __(
			'Remove the “%s” language switcher from the footer?',
			'extendify-local',
		),
	};
	return sprintf(
		asks[placeOf(switcher.location)] ??
			// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it removes that switcher.
			__('Remove the “%s” language switcher?', 'extendify-local'),
		name,
	);
};

const moveSwitcherAsk = ({ index, version, location }) => {
	const switcher = foundSwitcher(version, index);
	if (!switcher) return null;
	const name = switcher.name || designName(switcher.template);
	const asks = {
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it moves that switcher to the bottom of every page.
		bottom: __(
			'Move the “%s” language switcher to the bottom of the page?',
			'extendify-local',
		),
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it moves that switcher into the website's header.
		header: __(
			'Move the “%s” language switcher to the header?',
			'extendify-local',
		),
		// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it moves that switcher into the website's footer.
		footer: __(
			'Move the “%s” language switcher to the footer?',
			'extendify-local',
		),
	};
	return sprintf(
		asks[placeOf(location)] ??
			// translators: %s is the name of a language switcher on the user's website, like Dropdown. The AI Agent asks this before it moves that switcher to another place on the page.
			__(
				'Move the “%s” language switcher to another place on the page?',
				'extendify-local',
			),
		name,
	);
};

const switcherLabels = () => ({
	// translators: Label of the menu on the AI Agent's form for adding a Weglot language switcher to the user's website; it picks how the switcher looks.
	template: __('Design', 'extendify-local'),
});

// Weglot's codes are lowercase and hyphenated, unlike pt_BR.
const weglotCode = (code) => String(code).toLowerCase().replaceAll('_', '-');

// Each language under its own name, as WordPress's Site Language menu shows it.
const languageOptions = (languages) => {
	const locale = document.documentElement.lang || undefined;
	return languages
		.map(({ code, localName }) => ({ value: code, label: localName }))
		.sort((a, b) => a.label.localeCompare(b.label, locale));
};

const languageControls = ({ language }) => {
	weglotLanguages();
	const { languages } = useWeglotLanguagesStore.getState();
	// Still loading, so a text box isn't swapped for a menu as the user looks.
	if (!languages)
		return { language: { type: 'select', options: [], loading: true } };
	if (!languages.length) return {};
	return {
		language: selectControl(
			languageOptions(languages),
			language && weglotCode(language),
		),
	};
};

const languageLabels = () => ({
	// translators: Label of the menu on the AI Agent's form for adding, hiding or removing one of the languages Weglot translates the user's website into.
	language: __('Language', 'extendify-local'),
});

const languageForm = { labels: languageLabels, controls: languageControls };

// Null for a code Weglot doesn't list, so the menu picks one; the code itself while the list can't be had.
const languageNamed = (code) => {
	if (typeof code !== 'string' || !code.trim()) return null;
	const { languages } = useWeglotLanguagesStore.getState();
	if (!languages) weglotLanguages();
	if (!languages?.length) return code;
	return (
		languages.find((each) => each.code === weglotCode(code))?.localName ?? null
	);
};

const showsOrHides = ({ published }) => typeof published === 'boolean';

const updateLanguageForm = {
	...languageForm,
	watches: useWeglotLanguagesStore,
	asks: (input) =>
		showsOrHides(input) && Boolean(languageNamed(input.language)),
	hidden: (input) => (showsOrHides(input) ? ['published'] : []),
	title: ({ published }) => {
		if (!showsOrHides({ published })) return '';
		return published
			? // translators: Title of the AI Agent's form for showing one of the languages Weglot translates the user's website into, which was hidden from visitors. The user picks the language below it.
				__('Show a language', 'extendify-local')
			: // translators: Title of the AI Agent's form for hiding one of the languages Weglot translates the user's website into from visitors. The user picks the language below it.
				__('Hide a language', 'extendify-local');
	},
	submitLabel: ({ published }) => {
		if (!showsOrHides({ published })) return '';
		return published
			? // translators: Button on the AI Agent's form that shows a language of the user's website to visitors again.
				_x('Show', 'a language to visitors', 'extendify-local')
			: // translators: Button on the AI Agent's form that hides a language of the user's website from visitors.
				_x('Hide', 'a language from visitors', 'extendify-local');
	},
	ask: ({ language, published }) =>
		sprintf(
			published
				? // translators: %s is a language in its own name, like Español. The AI Agent asks this before it shows that translation of the user's website to visitors again.
					__('Show %s to your visitors?', 'extendify-local')
				: // translators: %s is a language in its own name, like Español. The AI Agent asks this before it hides that translation of the user's website from visitors.
					__('Hide %s from your visitors?', 'extendify-local'),
			languageNamed(language) ?? language,
		),
	button: (input) => ({ label: updateLanguageForm.submitLabel(input) }),
};

const removeLabel = () =>
	// translators: Button that removes a language Weglot translates the user's website into, on the AI Agent's form or question.
	_x('Remove', 'a language from the website', 'extendify-local');

const removeLanguageForm = {
	...languageForm,
	watches: useWeglotLanguagesStore,
	asks: ({ language }) => Boolean(languageNamed(language)),
	// translators: Title of the AI Agent's form for removing one of the languages Weglot translates the user's website into. The user picks the language below it.
	title: () => __('Remove a language', 'extendify-local'),
	submitLabel: removeLabel,
	ask: ({ language }) =>
		sprintf(
			// translators: %s is a language in its own name, like Español. The AI Agent asks this before it removes that translation from the user's website.
			__('Remove %s from your site?', 'extendify-local'),
			languageNamed(language) ?? language,
		),
	button: () => ({ label: removeLabel(), danger: true }),
};

const pathKinds = () => ({
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the page address the user types follows it.
	IS_EXACTLY: __('The page whose address is exactly', 'extendify-local'),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the text the user types follows it.
	CONTAIN: __('Pages whose address contains', 'extendify-local'),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the start of a page address the user types follows it.
	START_WITH: __('Pages whose address starts with', 'extendify-local'),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the end of a page address the user types follows it.
	END_WITH: __('Pages whose address ends with', 'extendify-local'),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website: every page but one; that page's address follows it.
	NOT_IS_EXACTLY: __(
		'Every page except the one whose address is exactly',
		'extendify-local',
	),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the text the user types follows it.
	NOT_CONTAIN: __(
		"Every page whose address doesn't contain",
		'extendify-local',
	),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the start of a page address the user types follows it.
	NOT_START_WITH: __(
		"Every page whose address doesn't start with",
		'extendify-local',
	),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; the end of a page address the user types follows it.
	NOT_END_WITH: __(
		"Every page whose address doesn't end with",
		'extendify-local',
	),
	// translators: A choice on the AI Agent's form for pages Weglot leaves untranslated on the user's website; a regular expression the user types follows it.
	MATCH_REGEX: __('Pages whose address matches the pattern', 'extendify-local'),
});

const stopLabel = () =>
	// translators: Button on the AI Agent's form or question that makes Weglot leave some pages of the user's website untranslated.
	__('Stop translating', 'extendify-local');

const pathForm = {
	fields: ['type', 'value'],
	// Lists get no control, so without this a rule for some languages reads as for all.
	title: ({ languages }) => {
		const named = [languages ?? []]
			.flat()
			.map((code) => languageNamed(code) ?? code);
		if (!named.length) return '';
		return sprintf(
			// translators: Title of the AI Agent's form for pages of the user's website that Weglot leaves untranslated in only some of its languages. %s is those languages, each in its own name, like Español, Français.
			__('Stop translating pages into %s', 'extendify-local'),
			named.join(', '),
		);
	},
	hidden: ['languages', 'exclusion_behavior', 'language_button_displayed'],
	labels: () => ({
		// translators: Label of the menu on the AI Agent's form that picks which pages of the user's website Weglot leaves untranslated, like "Pages whose address starts with".
		type: __('Which pages', 'extendify-local'),
		// translators: Label of the box on the AI Agent's form for the page address, or part of one, that Weglot leaves untranslated, like /checkout.
		value: __('Page address', 'extendify-local'),
	}),
	controls: ({ type }) => {
		const kinds = pathKinds();
		return {
			type: selectControl(
				Object.entries(kinds).map(([value, label]) => ({ value, label })),
				type,
			),
		};
	},
};

// The NOT_ kinds and a pattern can leave most of the site untranslated, so those keep the form.
const excludeAsks = () => ({
	// translators: %s is a page address on the user's website, like /team. The AI Agent asks this before Weglot stops translating that one page.
	IS_EXACTLY: __('Stop translating the %s page?', 'extendify-local'),
	// translators: %s is the start of page addresses on the user's website, like /blog. The AI Agent asks this before Weglot stops translating every page whose address starts with it.
	START_WITH: __(
		'Stop translating %s and every page whose address starts with it?',
		'extendify-local',
	),
	// translators: %s is part of page addresses on the user's website, like team. The AI Agent asks this before Weglot stops translating every page whose address has it.
	CONTAIN: __(
		'Stop translating every page whose address has “%s” in it?',
		'extendify-local',
	),
	// translators: %s is the end of page addresses on the user's website, like .pdf. The AI Agent asks this before Weglot stops translating every page whose address ends with it.
	END_WITH: __(
		'Stop translating every page whose address ends with “%s”?',
		'extendify-local',
	),
});

const includeAsks = () => ({
	// translators: %s is a page address on the user's website, like /team. The AI Agent asks this before Weglot translates that page again.
	IS_EXACTLY: __('Translate the %s page again?', 'extendify-local'),
	// translators: %s is the start of page addresses on the user's website, like /blog. The AI Agent asks this before Weglot translates every page whose address starts with it again.
	START_WITH: __(
		'Translate %s and every page whose address starts with it again?',
		'extendify-local',
	),
	// translators: %s is part of page addresses on the user's website, like team. The AI Agent asks this before Weglot translates every page whose address has it again.
	CONTAIN: __(
		'Translate every page whose address has “%s” in it again?',
		'extendify-local',
	),
	// translators: %s is the end of page addresses on the user's website, like .pdf. The AI Agent asks this before Weglot translates every page whose address ends with it again.
	END_WITH: __(
		'Translate every page whose address ends with “%s” again?',
		'extendify-local',
	),
});

const askedPath = (asks, rule) => {
	const asked = asks()[rule?.type];
	if (!asked || typeof rule.value !== 'string' || !rule.value.trim()) {
		return null;
	}
	return sprintf(asked, rule.value.trim());
};

const addPathForm = {
	...pathForm,
	// The question can't say a rule covers only some languages.
	asks: (input) =>
		!input.languages?.length && Boolean(askedPath(excludeAsks, input)),
	title: (input) =>
		pathForm.title(input) ||
		// translators: Title of the AI Agent's form for pages of the user's website that Weglot leaves untranslated.
		__('Stop translating pages', 'extendify-local'),
	submitLabel: stopLabel,
	ask: (input) => askedPath(excludeAsks, input),
	button: () => ({ label: stopLabel() }),
};

const translateAgainLabel = () =>
	// translators: Button on the AI Agent's question that makes Weglot translate pages of the user's website again, which it had left untranslated.
	__('Translate again', 'extendify-local');

const removePathForm = {
	ask: ({ id }) => askedPath(includeAsks, foundExcludedPath(id)),
	button: ({ id }) =>
		askedPath(includeAsks, foundExcludedPath(id))
			? { label: translateAgainLabel() }
			: null,
};

const deleteBackupAsk = ({ id }) => {
	if (!id) return null;
	const backup = foundBackup(id);
	if (!backup) {
		return sprintf(
			// translators: %s is the number Duplicator gave a backup of the user's website, like 12. The AI Agent asks this before it deletes that backup, when it can't read the backup's name.
			__(
				'Permanently delete backup number %s from this site?',
				'extendify-local',
			),
			id,
		);
	}
	return sprintf(
		// translators: %1$s is the name of a backup of the user's website; %2$s is the date and time it was made. The AI Agent asks this before it deletes that backup.
		__(
			'Permanently delete the backup “%1$s” (%2$s) from this site?',
			'extendify-local',
		),
		backup.name,
		backupTime(backup.created),
	);
};

const productOnPage = (id) => {
	const { pageProducts = [], viewedProduct } =
		abilityContext().woocommerce ?? {};
	return [viewedProduct, ...pageProducts].find((each) => each?.id === id)
		?.title;
};

// Fields each ability's form adds to the agent's, and ones it hides but still sends.
export const ABILITY_FORMS = {
	'woocommerce/product-create': {
		fields: [
			'name',
			'regular_price',
			'short_description',
			'description',
			'images',
		],
		hidden: ['product_type_alias'],
		defaults: { product_type_alias: 'physical' },
		labels: productLabels,
		controls: productControls,
	},
	// Its picture shows only when the agent asked for one, so a price change keeps a short form.
	'woocommerce/product-update': {
		hidden: ['product_type_alias'],
		labels: productLabels,
		controls: productControls,
		title: ({ id, name }) => productOnPage(id) || name || foundProductName(id),
	},
	// With nothing to fill in, it asks on the card that names its credits.
	'imagify/optimize-media': {
		hidden: ['media_id', 'media_filename', 'media_url', 'optimization_level'],
	},
	// Only the media library is optimized, so it asks on the Allow card.
	'imagify/bulk-optimize': {
		hidden: ['context', 'optimization_level'],
	},
	'imagify/restore-media': {
		hidden: ['media_id', 'media_filename', 'media_url'],
	},
	// A template's slug and the editor mode mean nothing to the user; the agent's picks still go.
	'charitable/create-campaign': {
		hidden: ['template', 'mode'],
	},
	// Where a field goes is field ids, which mean nothing on a form, so it asks on the Allow card.
	'extendify/wpforms-move-field': {
		hidden: ['position', 'next_to'],
	},
	// Typed over its key, a type's name like "dropdown" is refused, so it's picked by name.
	'wpforms/add-field': {
		fields: [
			'type',
			'label',
			'description',
			'placeholder',
			'choices',
			'required',
		],
		hidden: [
			'size',
			'label_hide',
			'default_value',
			'input_columns',
			'style',
			'extensions',
			'max_size',
			'max_file_number',
			'media_library',
		],
		labels: fieldLabels,
		controls: fieldControls,
	},
	// Weglot refuses a design name it doesn't have, so it's picked.
	'weglot/add-switcher': {
		hidden: ['name'],
		labels: switcherLabels,
		controls: ({ template }) => ({
			template: selectControl(switcherDesigns(), template),
		}),
	},
	// A switcher's list index and version mean nothing on a form, so it asks on the Allow card.
	'weglot/remove-switcher': {
		hidden: ['index', 'version'],
		ask: removeSwitcherAsk,
	},
	'weglot/move-switcher': {
		hidden: ['index', 'version'],
		ask: moveSwitcherAsk,
	},
	// Weglot refuses a code it doesn't know, so it's picked.
	'weglot/add-language': { ...languageForm, hidden: ['published'] },
	'weglot/update-language': updateLanguageForm,
	'weglot/remove-language': removeLanguageForm,
	// Weglot's type names, like START_WITH, mean nothing to a site owner, so a plain rule is only confirmed.
	'weglot/add-excluded-path': addPathForm,
	'weglot/update-excluded-path': {
		...pathForm,
		hidden: [...pathForm.hidden, 'id'],
	},
	'weglot/remove-excluded-path': removePathForm,
	'duplicator/backup-queue': {
		// The agent always sends a reason, and a visible field turns the question into a form.
		hidden: ({ scope }) => ['reason', ...(scope === 'all' ? ['scope'] : [])],
		ask: () =>
			// translators: The AI Agent asks this before it starts a backup of the user's website. "It" is the backup.
			__(
				'Ready to back up your site? It runs in the background, so you can keep working.',
				'extendify-local',
			),
		button: () => ({
			// translators: Button that starts a backup of the user's website, once the user confirms it in the AI Agent's chat.
			label: __('Back up now', 'extendify-local'),
			// translators: Button that closes the AI Agent's question about backing up the user's website, without starting a backup.
			dismiss: __('Not now', 'extendify-local'),
		}),
	},
	// The usual Cancel button would read as cancelling the backup.
	'duplicator/backup-cancel': {
		ask: ({ id }) =>
			id &&
			// translators: The AI Agent asks this before it stops a backup of the user's website that is still running.
			__('Are you sure you want to cancel the backup?', 'extendify-local'),
		button: ({ id }) =>
			id && {
				// translators: Button that stops a backup of the user's website that is still running, once the user confirms it in the AI Agent's chat.
				label: __('Cancel backup', 'extendify-local'),
				// translators: Button that closes the AI Agent's question about stopping a running backup of the user's website, and lets the backup go on.
				dismiss: __('Keep running', 'extendify-local'),
			},
	},
	'duplicator/backup-delete': {
		watches: useBackupsStore,
		ask: deleteBackupAsk,
	},
};

export const inlineOf = (part) => {
	const name = getToolName(part);
	if (name in INLINE) return INLINE[name];
	if (part.state !== 'output-available') return null;
	const { canceled, refused, skipped, open, switchedOff } = part.output ?? {};
	// The agent's line says why in its own words, which leave out the link.
	if (switchedOff in SWITCHES) return SwitchedOff;
	if (canceled || refused || skipped || open) return null;
	return ABILITY_CARDS[abilityOf(name)] ?? null;
};
