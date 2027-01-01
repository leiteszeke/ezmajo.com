import { BLOCK, BLOCK_TYPE } from '@agentx/lib/block-box';

// A button's look is its link's, which is where its own font size and colors go.
export const drawnOf = (element) =>
	element.getAttribute(BLOCK_TYPE) === 'core/button'
		? (element.querySelector('a, button') ?? element)
		: element;

const blockById = (doc, id) =>
	doc.querySelector(`[${BLOCK}="${CSS.escape(id)}"]`);

// Words and type pass down from the parent when nothing on the block sets them.
const INHERITED = [
	'color',
	'font-size',
	'font-family',
	'font-weight',
	'font-style',
	'line-height',
	'letter-spacing',
	'text-align',
	'text-transform',
];
// What a try measures when it names nothing, beside any property it sets.
const MEASURED = [
	'font-size',
	'color',
	'background-color',
	'padding-top',
	'padding-right',
	'padding-bottom',
	'padding-left',
	'margin-top',
	'margin-bottom',
	'line-height',
	'font-weight',
];
const MOST_OVERRIDDEN = 3;

// Where a stylesheet comes from, in the words the agent reads back to the user.
const SOURCES = [
	[
		/^block-style-variation-styles/,
		"the site's style preset for this kind of block",
	],
	[/^global-styles/, "the theme's global styles"],
	[/^wp-block-custom-css/, 'custom CSS added to a block'],
	[/^core-block-supports/, "the block's own settings"],
	[/^extendable-/, 'the theme'],
	[/^wp-block-|^wp-/, "WordPress's styles for this kind of block"],
	[/^extendify-/, "the site's style touches"],
];

const ownerOf = (sheet, doc) =>
	sheet?.ownerNode ??
	[...doc.querySelectorAll('style, link')].find((node) => node.sheet === sheet);

const sourceOf = (sheet, doc) => {
	const id = ownerOf(sheet, doc)?.id ?? '';
	const found = SOURCES.find(([pattern]) => pattern.test(id));
	if (found) return found[1];
	const plugin = /\/plugins\/([^/]+)\//.exec(sheet?.href ?? '')?.[1];
	if (plugin) return `the ${plugin} plugin`;
	return sheet?.href ? 'a stylesheet' : 'styles on the page';
};

// Ids, then classes, attributes and pseudo-classes, then elements; :where() counts nothing.
export const specificityOf = (selector) => {
	let rest = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
	const counts = [0, 0, 0];
	rest = rest.replace(
		/:(?:is|not|has)\(((?:[^()]|\([^()]*\))*)\)/g,
		(_, inner) => {
			const most = inner
				.split(',')
				.map((part) => specificityOf(part.trim()))
				.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
			for (const [at, n] of (most ?? [0, 0, 0]).entries()) counts[at] += n;
			return ' ';
		},
	);
	counts[0] += (rest.match(/#[\w-]+/g) ?? []).length;
	counts[1] += (rest.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length;
	counts[2] += (
		rest
			.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|:+[\w-]+/g, ' ')
			.match(/(^|[\s>+~])[a-z][\w-]*/gi) ?? []
	).length;
	return counts;
};

const higher = (a, b) => {
	for (let at = 0; at < 3; at++) if (a[at] !== b[at]) return a[at] - b[at];
	return 0;
};

const matchingPart = (element, selectorText) =>
	selectorText
		.split(/,(?![^(]*\))/)
		.map((part) => part.trim())
		.filter((part) => part && !part.includes('::'))
		.filter((part) => {
			try {
				return element.matches(part);
			} catch {
				return false;
			}
		})
		.map((part) => ({ part, specificity: specificityOf(part) }))
		.sort((a, b) => higher(b.specificity, a.specificity))[0];

const conditionHolds = (rule, win) => {
	if (rule.media) return win.matchMedia(rule.media.mediaText || 'all').matches;
	if (typeof rule.conditionText === 'string' && 'supports' in win.CSS) {
		try {
			return win.CSS.supports(rule.conditionText);
		} catch {
			return true;
		}
	}
	return true;
};

// Every rule on the page that sets the property on the element, in the order the page lists them.
const rulesSetting = (element, property) => {
	const doc = element.ownerDocument;
	const win = doc.defaultView;
	const found = [];
	let order = 0;
	const walk = (rules, sheet, parent) => {
		for (const rule of rules) {
			order++;
			if (rule.selectorText !== undefined) {
				const text = parent
					? rule.selectorText.replace(/&/g, `:is(${parent})`)
					: rule.selectorText;
				const value = rule.style?.getPropertyValue(property);
				const match = value ? matchingPart(element, text) : null;
				if (match) {
					found.push({
						selector: match.part,
						value: value.trim(),
						important: rule.style.getPropertyPriority(property) === 'important',
						specificity: match.specificity,
						order,
						from: sourceOf(sheet, doc),
					});
				}
				if (rule.cssRules?.length) walk(rule.cssRules, sheet, text);
				continue;
			}
			if (rule.cssRules && conditionHolds(rule, win)) {
				walk(rule.cssRules, sheet, parent);
			}
		}
	};
	for (const sheet of doc.styleSheets) {
		let rules;
		try {
			rules = sheet.cssRules;
		} catch {
			continue;
		}
		if (rules) walk(rules, sheet, null);
	}
	const inline = element.style.getPropertyValue(property);
	if (inline) {
		found.push({
			selector: 'its style attribute',
			value: inline.trim(),
			important: element.style.getPropertyPriority(property) === 'important',
			specificity: [1000, 0, 0],
			order: Number.MAX_SAFE_INTEGER,
			from: "the block's own settings",
		});
	}
	return found.sort(
		(a, b) =>
			Number(b.important) - Number(a.important) ||
			higher(b.specificity, a.specificity) ||
			b.order - a.order,
	);
};

const describe = (element) =>
	element.getAttribute(BLOCK_TYPE) ??
	`${element.tagName.toLowerCase()}${element.classList[0] ? `.${element.classList[0]}` : ''}`;

const resolved = (value, element) =>
	value.replace(/var\((--[\w-]+)[^)]*\)/g, (whole, name) => {
		const shown = element.ownerDocument.defaultView
			.getComputedStyle(element)
			.getPropertyValue(name)
			.trim();
		return shown ? `${whole} (${shown})` : whole;
	});

const shownRule = (rule, element) => ({
	selector: rule.selector,
	value: resolved(rule.value, element),
	from: rule.from,
	...(rule.important && { important: true }),
});

// The rule that draws the property on the block, where it comes from, and what it wins over.
export const ruleFor = (element, property) => {
	const drawn = element.ownerDocument.defaultView
		.getComputedStyle(element)
		.getPropertyValue(property);
	let at = element;
	let rules = rulesSetting(at, property);
	const passes = INHERITED.includes(property);
	while (!rules.length && passes && at.parentElement) {
		at = at.parentElement;
		rules = rulesSetting(at, property);
	}
	const [winner, ...rest] = rules;
	return {
		property,
		drawn,
		...(winner
			? { winner: shownRule(winner, at) }
			: {
					winner: null,
					why: 'No rule sets it, so it is the browser default.',
				}),
		...(at !== element && { inheritedFrom: describe(at) }),
		...(rest.length && {
			overrides: rest
				.slice(0, MOST_OVERRIDDEN)
				.map((rule) => shownRule(rule, at)),
		}),
	};
};

const measure = (element, properties) => {
	const style = element.ownerDocument.defaultView.getComputedStyle(element);
	const box = element.getBoundingClientRect();
	return {
		...Object.fromEntries(
			properties.map((property) => [
				property,
				style.getPropertyValue(property),
			]),
		),
		width: `${Math.round(box.width)}px`,
		height: `${Math.round(box.height)}px`,
	};
};

// WordPress draws each theme value class with !important.
const PRESET_KINDS = [
	[/^has-[\w-]+-background-color$/, ['background-color', 'background']],
	[/^has-[\w-]+-gradient-background$/, ['background-image', 'background']],
	[/^has-[\w-]+-border-color$/, ['border-color', 'border']],
	[/^has-[\w-]+-font-size$/, ['font-size']],
	[/^has-[\w-]+-font-family$/, ['font-family']],
	[/^has-[\w-]+-color$/, ['color']],
];
// These match a value pattern but name no value.
const MARKERS = ['has-text-color', 'has-link-color', 'has-border-color'];
const kindOf = (name) =>
	MARKERS.includes(name)
		? undefined
		: PRESET_KINDS.find(([pattern]) => pattern.test(name));

// Sets the styles or classes on the block for one measure, then puts it back as it was.
export const tryOn = (
	element,
	{ styles = {}, classes = [], important = false, setting = false },
) => {
	const properties = [...new Set([...MEASURED, ...Object.keys(styles)])];
	const before = measure(element, properties);
	const had = element.getAttribute('style');
	const hadClasses = element.getAttribute('class');
	// Saving a setting takes off the block's own theme value of that kind, which would outdraw the try.
	const kinds = [
		...classes.map(kindOf),
		...(setting
			? PRESET_KINDS.filter(([, draws]) =>
					Object.keys(styles).some((property) => draws.includes(property)),
				)
			: []),
	].filter(Boolean);
	const replaced = [...element.classList].filter(
		(name) => !classes.includes(name) && kinds.includes(kindOf(name)),
	);
	// A transition draws the old value first, so a button's tried color read as unchanged.
	const still = () =>
		element.style.setProperty('transition', 'none', 'important');
	const putBack = () => {
		if (hadClasses === null) element.removeAttribute('class');
		else element.setAttribute('class', hadClasses);
		if (had === null) element.removeAttribute('style');
		else element.setAttribute('style', had);
	};
	try {
		still();
		for (const [property, value] of Object.entries(styles)) {
			element.style.setProperty(
				property,
				String(value),
				important ? 'important' : '',
			);
		}
		element.classList.remove(...replaced);
		element.classList.add(...classes);
		return { before, after: measure(element, properties) };
	} finally {
		// Back with no transition first, or the tried value fades out on the page.
		putBack();
		still();
		measure(element, properties);
		putBack();
	}
};

const elementFor = (doc, id) => {
	const block = doc && blockById(doc, id);
	return block ? drawnOf(block) : null;
};

export const readRules = (doc, { block, properties = [] }) => {
	const element = elementFor(doc, block);
	if (!element) return { refused: true, code: 'not_found' };
	return {
		block,
		rules: properties.map((property) => ruleFor(element, property)),
	};
};

// A value that loads something sends a request from the admin's browser to wherever it names.
// A backslash can escape any of these names past the check.
const LOADS =
	/url\s*\(|image-set\s*\(|src\s*\(|expression\s*\(|javascript:|@import|\\/i;

// "font-size: 22px; padding: 12px" as the property and value of each.
const declarationsOf = (css = '') =>
	Object.fromEntries(
		css
			.split(';')
			.map((line) => line.split(':'))
			.filter(
				([property, ...value]) => property?.trim() && value.join(':').trim(),
			)
			.map(([property, ...value]) => [
				property.trim().toLowerCase(),
				value
					.join(':')
					.replace(/!important/i, '')
					.trim(),
			]),
	);

export const tryStyle = (
	doc,
	{ block, css, styles, classes, important, setting },
) => {
	const element = elementFor(doc, block);
	if (!element) return { refused: true, code: 'not_found' };
	const tried = { ...styles, ...declarationsOf(css) };
	if (Object.values(tried).some((value) => LOADS.test(String(value)))) {
		return { refused: true, code: 'bad_args' };
	}
	const { before, after } = tryOn(element, {
		styles: tried,
		classes,
		important,
		setting,
	});
	const changed = Object.fromEntries(
		Object.keys(after)
			.filter((key) => before[key] !== after[key])
			.map((key) => [key, [before[key], after[key]]]),
	);
	return {
		block,
		draws: after,
		...(Object.keys(changed).length
			? { changed }
			: {
					unchanged: 'Nothing it draws changed: a stronger rule holds these.',
				}),
	};
};

// What each font size preset draws on the block, which a stronger rule can hold at one size.
export const presetSizesOn = (element, slugs) => {
	const target = drawnOf(element);
	const style = target.ownerDocument.defaultView.getComputedStyle(target);
	// The size it has now would sit beside each one tried, and the later rule would win.
	const own = [...target.classList].filter((name) =>
		/^has-[\w-]+-font-size$/.test(name),
	);
	const inline = target.style.getPropertyValue('font-size');
	const priority = target.style.getPropertyPriority('font-size');
	target.classList.remove(...own);
	target.style.removeProperty('font-size');
	try {
		return Object.fromEntries(
			slugs.map((slug) => {
				target.classList.add(`has-${slug}-font-size`);
				const size = style.getPropertyValue('font-size');
				target.classList.remove(`has-${slug}-font-size`);
				return [slug, size];
			}),
		);
	} finally {
		target.classList.add(...own);
		if (inline) target.style.setProperty('font-size', inline, priority);
	}
};

// The theme's font size presets, as its global styles name their classes.
export const fontSizeSlugs = (doc) => {
	const sheet = doc.getElementById('global-styles-inline-css')?.sheet;
	let text = '';
	try {
		text = [...(sheet?.cssRules ?? [])]
			.map(({ cssText }) => cssText)
			.join('\n');
	} catch {
		return [];
	}
	return [
		...new Set(
			[...text.matchAll(/\.has-([\w-]+)-font-size\b/g)].map(([, slug]) => slug),
		),
	];
};

const SIZED = [
	'core/button',
	'core/heading',
	'core/paragraph',
	'core/list',
	'core/list-item',
	'core/site-title',
	'core/quote',
];

// "small 13px, medium 16px": a stronger rule can draw every preset at one size.
export const sizesDrawn = (element) => {
	if (!SIZED.includes(element.getAttribute(BLOCK_TYPE))) return null;
	const slugs = fontSizeSlugs(element.ownerDocument);
	if (!slugs.length) return null;
	return Object.entries(presetSizesOn(element, slugs))
		.map(([slug, size]) => `${slug} ${size}`)
		.join(', ');
};
