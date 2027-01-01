import { showSaved } from '@agentx/lib/settings';
import { usePluginsStore } from '@agentx/state/plugins';
import apiFetch from '@wordpress/api-fetch';
import { dateI18n, getSettings } from '@wordpress/date';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { create } from 'zustand';

// Its card reloads the site once Imagify says it's done.
const WATCHED = ['imagify/optimize-media'];

// Each product the chat changed, by id, so the card that made it keeps up.
export const useProductsStore = create(() => ({}));

// A product found off the page, so its update form can still name it.
const found = new Map();
export const foundProductName = (id) => found.get(id);

// Weglot picks a switcher by its place in a list read earlier, so the ask names it from that list.
const switcherLists = new Map();
export const foundSwitcher = (version, index) =>
	switcherLists.get(version)?.find((each) => each.index === index);

const listSwitchers = ({ switchers, version }) =>
	Array.isArray(switchers) && version && switcherLists.set(version, switchers);

const movedSwitcher = ({ version }, { version: was, index, location }) => {
	const list = switcherLists.get(was);
	if (!list || !version) return;
	switcherLists.set(
		version,
		list.map((each) => (each.index === index ? { ...each, location } : each)),
	);
};

// Weglot removes an exclusion by its id, so the ask names it from the rules read earlier.
const excludedPaths = new Map();
export const foundExcludedPath = (id) => excludedPaths.get(id);

const listExcludedPaths = ({ excluded_paths: paths }) => {
	if (!Array.isArray(paths)) return;
	for (const path of paths) if (path?.id) excludedPaths.set(path.id, path);
};

// Duplicator deletes a backup by its id, so the ask names it from here; null for one it couldn't name.
export const useBackupsStore = create(() => ({}));

const listBackups = (backups) =>
	useBackupsStore.setState(
		Object.fromEntries(
			backups.map(({ id, name, created }) => [
				id,
				name && created ? { name, created } : null,
			]),
		),
	);

// Duplicator answers in UTC, and its own list shows the site's time.
export const backupTime = (created) =>
	dateI18n(getSettings().formats.datetime, `${created.replace(' ', 'T')}Z`);

const dated = (backup) =>
	backup?.created ? { ...backup, created: backupTime(backup.created) } : backup;

const ANSWERS = {
	'duplicator/backup-list': (answer) => ({
		...answer,
		backups: answer.backups?.map(dated),
	}),
	'duplicator/backup-get': dated,
	'duplicator/backup-protection-status': (answer) => ({
		...answer,
		last_remote_backup: dated(answer.last_remote_backup),
	}),
};

const readingBackups = new Set();
export const foundBackup = (id) => {
	const backup = useBackupsStore.getState()[id];
	if (backup !== undefined || !id || readingBackups.has(id)) return backup;
	readingBackups.add(id);
	runAbility('duplicator/backup-get', { id })
		.catch(() => listBackups([{ id }]))
		.finally(() => readingBackups.delete(id));
	return null;
};

// WPForms' field types on this site, Pro adding more, named in the site's language.
export const useFieldTypesStore = create(() => ({ types: null }));

// Plans place forms from this list, which otherwise holds only the forms at page load.
const listForm = (id, title) => {
	if (!id || !title) return;
	const { summary } = usePluginsStore.getState();
	const forms = summary?.forms?.forms ?? [];
	const form = { id, title };
	usePluginsStore.setState({
		summary: {
			...summary,
			forms: {
				plugin: 'WPForms',
				forms: forms.some((each) => each.id === id)
					? forms.map((each) => (each.id === id ? form : each))
					: [...forms, form],
			},
		},
	});
};

const FOLLOWS = {
	'woocommerce/products-query': ({ products = [] }) => {
		for (const { id, name } of products) if (name) found.set(id, name);
	},
	'woocommerce/product-update': ({ product }) =>
		product && useProductsStore.setState({ [product.id]: product }),
	'woocommerce/product-delete': ({ deleted, id }) =>
		deleted && useProductsStore.setState({ [id]: { deleted: true } }),
	'wpforms/describe-editing-schema': ({ field_types: types }) =>
		Array.isArray(types) && useFieldTypesStore.setState({ types }),
	'wpforms/create-form': ({ form_id: id }, { title }) => listForm(id, title),
	'duplicator/backup-list': ({ backups }) =>
		Array.isArray(backups) && listBackups(backups),
	'duplicator/backup-get': (backup) => backup.id && listBackups([backup]),
	'weglot/get-switchers': listSwitchers,
	'weglot/remove-switcher': listSwitchers,
	'weglot/move-switcher': movedSwitcher,
	'weglot/get-translation-rules': listExcludedPaths,
	'wpforms/update-form-settings': (
		{ form_id: id, updated = [] },
		{ settings },
	) => updated.includes('form_title') && listForm(id, settings?.form_title),
};

let asking = null;
export const fieldTypes = () => {
	const { types } = useFieldTypesStore.getState();
	if (types) return Promise.resolve(types);
	asking ??= runAbility('wpforms/describe-editing-schema', {})
		.then(({ field_types: listed = [] }) => listed)
		.catch(() => [])
		.finally(() => {
			asking = null;
		});
	return asking;
};

// WPForms takes a field type by its key, and the agent or the user may give the name it shows, like Dropdown.
export const keyedType = (type, known) =>
	known.find((each) => each.type === type)?.type ??
	known.find(({ label }) => label?.toLowerCase() === String(type).toLowerCase())
		?.type ??
	type;

const keyedTypes = async (types) => {
	const known = await fieldTypes();
	return types.map((type) => keyedType(type, known));
};

// Weglot shows hidden languages to admins, and the frame loads as one, so the hide looks failed.
const NOTES = {
	'weglot/update-language': ({ published }) =>
		published === false && {
			forUser:
				'Visitors no longer see this language. Administrators still see it in the language switcher so they can preview it.',
		},
};

const isRecord = (value) =>
	Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const INPUTS = {
	'imagify/bulk-optimize': async (input) => ({ context: 'wp', ...input }),
	'wpforms/add-field': async (input) => {
		const [type] = await keyedTypes([input.type]);
		return { ...input, type };
	},
	'wpforms/create-form': async (input) => {
		if (!Array.isArray(input.fields)) return input;
		const types = await keyedTypes(input.fields.map((field) => field?.type));
		return {
			...input,
			fields: input.fields.map((field, at) => ({ ...field, type: types[at] })),
		};
	},
};

// Tool names can't hold a slash, and ability names never hold an underscore.
export const abilityOf = (tool) =>
	tool.includes('__') ? tool.replace('__', '/') : null;

export const abilityNamed = (name) => {
	for (const category of usePluginsStore.getState().abilities) {
		const ability = category.abilities.find((each) => each.name === name);
		if (ability) {
			return { ...ability, plugin: category.label, setup: category.setup };
		}
	}
	return null;
};

// Duplicator leaves idempotent unset on its delete, which then reads as an update.
const DELETES = ['duplicator/backup-delete'];

// Core's DELETE verb; destructive alone is an update, like a new price.
export const isDelete = ({ name, annotations }) =>
	DELETES.includes(name) ||
	Boolean(annotations.destructive && annotations.idempotent);

// SimplyBook leaves readonly unset on every ability; a list or get by its name only reads.
const READS = /^[^/]+\/(list|get|count|search|query|describe|find|read)-/;
const reads = (ability) =>
	ability.annotations.readonly ?? READS.test(ability.name);

export const asks = (name) => {
	const ability = abilityNamed(name);
	return Boolean(ability && !reads(ability));
};

export const readOnly = (name) => {
	const ability = abilityNamed(name);
	return Boolean(ability && reads(ability));
};

// The model sends null for a field it left out, which the ability's schema refuses.
const withoutNulls = (value) => {
	if (Array.isArray(value)) return value.map(withoutNulls);
	if (!value || typeof value !== 'object') return value;
	return Object.fromEntries(
		Object.entries(value)
			.filter(([, each]) => each != null)
			.map(([key, each]) => [key, withoutNulls(each)]),
	);
};

// A query string carries text, and PHP reads "false" as true.
const queryable = (value) => {
	if (typeof value === 'boolean') return Number(value);
	if (Array.isArray(value)) return value.map(queryable);
	if (!value || typeof value !== 'object') return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, each]) => [key, queryable(each)]),
	);
};

// The model never sees confirm, since the user's Allow is the confirmation.
const takesConfirm = (schema) =>
	[
		schema,
		...(schema?.oneOf ?? []),
		...(schema?.anyOf ?? []),
		...(schema?.allOf ?? []),
	].some((each) => each?.properties?.confirm?.type === 'boolean');

// Core reads a missing input as null, which an object schema without a default refuses.
const emptyInput = (schema) => {
	if (schema?.type !== 'object' || 'default' in schema) return null;
	return Object.fromEntries(
		Object.entries(schema.properties ?? {})
			.filter(([, each]) => each?.default !== undefined)
			.map(([key, each]) => [key, each.default]),
	);
};

const queried = (path, input) => {
	if (!input) return path;
	if (!Object.keys(input).length) return `${path}?input=`;
	return addQueryArgs(path, { input: queryable(input) });
};

// A plugin's own AI switch is the owner's to turn on, so its refusal links there.
export const SWITCHES = {
	duplicator_unsafe_disabled: {
		plugin: 'Duplicator',
		page: 'admin.php?page=duplicator-settings&tab=general',
	},
};

export const runAbility = async (name, given, { confirm = true } = {}) => {
	const ability = abilityNamed(name);
	if (!ability) throw new Error(`${name} isn't available on this site.`);
	if (ability.setup) {
		throw new Error(
			sprintf(
				// translators: %1$s is the name of a plugin on the user's site, like SimplyBook.me; %2$s is the address of its page in the WordPress dashboard. Said when the AI Agent can't use that plugin until it's connected to its account.
				__(
					"%1$s isn't connected to its account yet, so it can't do this. Connect it here: %2$s",
					'extendify-local',
				),
				ability.plugin,
				ability.setup,
			),
		);
	}
	const asked = accepted(
		ability.inputSchema,
		(await INPUTS[name]?.(given ?? {})) ?? given,
	);
	const sent = withoutNulls({
		...asked,
		...(takesConfirm(ability.inputSchema) && { confirm }),
	});
	const input = Object.keys(sent).length
		? sent
		: emptyInput(ability.inputSchema);
	const path = `/wp-abilities/v1/abilities/${name}/run`;
	const { method } = ability;
	// Marks the run as the agent's, which the plugin lets write where a plugin keeps AI writes off.
	const headers = { 'X-Extendify-Agent': '1' };
	const result = await apiFetch(
		method === 'POST'
			? { path, method, headers, ...(input && { data: { input } }) }
			: { path: queried(path, input), method, headers },
	).catch((error) => {
		// Core says the user isn't allowed, but the user is the site's administrator and the plugin said no.
		if (error?.code !== 'rest_ability_cannot_execute') throw error;
		throw new Error(
			sprintf(
				// translators: %s is the name of a plugin on the user's site, like SimplyBook.me. Said when that plugin refused an action the AI Agent asked it to run.
				__(
					'%s turned this down. It may need to be connected or set up in its own settings.',
					'extendify-local',
				),
				ability.plugin,
			),
		);
	});
	FOLLOWS[name]?.(result ?? {}, input ?? {});
	if (!reads(ability) && !WATCHED.includes(name)) await showSaved();
	const note = NOTES[name]?.(input ?? {});
	if (!isRecord(result)) return result;
	return { ...(ANSWERS[name]?.(result) ?? result), ...note };
};

const isSchema = (value) =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const withEnums = (a, b) =>
	a.enum && b.enum ? { ...a, enum: [...new Set([...a.enum, ...b.enum])] } : a;

// WooCommerce puts a product's fields in one oneOf branch per product type.
const flattened = (schema) => {
	const branches = [
		...(schema.oneOf ?? []),
		...(schema.anyOf ?? []),
		...(schema.allOf ?? []),
	]
		.filter(isSchema)
		.map(flattened);
	const properties = { ...schema.properties };
	for (const branch of branches) {
		for (const [key, property] of Object.entries(branch.properties)) {
			properties[key] = properties[key]
				? withEnums(properties[key], property)
				: property;
		}
	}
	const byAll = (branches[0]?.required ?? []).filter((key) =>
		branches.every((branch) => branch.required.includes(key)),
	);
	return { properties, required: [...(schema.required ?? []), ...byAll] };
};

const controlOf = (name, property) => {
	// A nullable field lists null among its choices.
	if (property.enum) {
		const options = property.enum.filter((option) => option !== null);
		return { type: 'select', options };
	}
	const type = [property.type].flat().find((each) => each !== 'null');
	if (type === 'boolean') return { type: 'checkbox' };
	if (type === 'integer' || type === 'number') return { type: 'number' };
	if (type !== 'string') return null;
	if (name.includes('price')) return { type: 'price' };
	return { type: name.includes('description') ? 'textarea' : 'text' };
};

const tidied = (name) => {
	const words = name.replace(/[_-]+/g, ' ').trim();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

// A closed schema refuses the whole run over one field it lacks, like a form default older versions needed.
const accepted = (schema, input) => {
	if (!input || !isSchema(schema) || schema.additionalProperties !== false) {
		return input;
	}
	const { properties } = flattened(schema);
	return Object.fromEntries(
		Object.entries(input).filter(([key]) => key in properties),
	);
};

// A field the schema lacks, or a list or object, has no control unless the form gives one; its value still goes with the run.
export const formFields = (
	schema,
	input,
	{ fields = [], hidden = [], labels = {}, controls = {} } = {},
) => {
	const { properties, required } = flattened(isSchema(schema) ? schema : {});
	// The agent looks an id up, and the user knows the thing by its name.
	const shown = [
		...new Set([...fields, ...Object.keys(input), ...required]),
	].filter((name) => !/(^|_)id$/.test(name) && !hidden.includes(name));
	return shown.flatMap((name) => {
		const control =
			controls[name] ??
			(isSchema(properties[name]) ? controlOf(name, properties[name]) : null);
		if (!control) return [];
		return [
			{
				name,
				label: labels[name] || tidied(name),
				value: input[name],
				...control,
				required: required.includes(name),
			},
		];
	});
};
