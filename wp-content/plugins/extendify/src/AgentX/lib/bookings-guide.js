import { useBookingsGuideStore } from '@agentx/state/bookings-guide';
import apiFetch from '@wordpress/api-fetch';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

const PATH = '/extendify/v1/agentx/bookings-guide';

export const refreshBookings = async () => {
	try {
		const bookings = await apiFetch({ path: PATH });
		useBookingsGuideStore.setState(bookings);
		return bookings;
	} catch (error) {
		// Disconnected or deactivated since the page loaded.
		if (error?.data?.status === 403) {
			useBookingsGuideStore.setState({ available: false });
		}
		throw error;
	}
};

export const markBookingsDone = async (step) => {
	useBookingsGuideStore.setState(({ steps }) => ({
		steps: { ...steps, [step]: 'done' },
	}));
	try {
		useBookingsGuideStore.setState(
			await apiFetch({ path: PATH, method: 'POST', data: { step } }),
		);
	} catch {
		// The step shows done at once; a lost save only shows it undone after a reload.
	}
};

const SIMPLYBOOK = '/simplybook/v1';
const PAGES = {
	services: 'v2/management?hash=services',
	team: 'v2/management?hash=providers',
	details: 'settings/company-info',
	hours: 'v2/management?hash=company-worktime/week',
};

// Each signed-in link works once, so every press asks for a new one.
// The tab opens before the wait, or the browser blocks it as a pop-up.
export const openSimplyBook = async (step) => {
	const tab = window.open('', '_blank');
	if (tab) tab.opener = null;
	const url = await apiFetch({
		path: addQueryArgs(`${SIMPLYBOOK}/get_login_url`, { path: PAGES[step] }),
	})
		.then((answer) => answer?.data?.simplybook_external_login_url)
		.catch(() => null);
	const page =
		url ||
		`${window.extSharedData?.adminUrl ?? '/wp-admin/'}admin.php?page=simplybook-integration`;
	if (tab) tab.location.href = page;
	else window.open(page, '_blank', 'noopener,noreferrer');
};

// Puts SimplyBook's refusals in one shape: its reasons by field under data.errors.
const refusalFrom = (body) => ({
	code: body?.data?.code === 'limit_reached' ? 'limit_reached' : body?.code,
	message: [body?.message, body?.data?.error].filter(Boolean).join(' '),
	data: { status: body?.data?.status, errors: body?.errors ?? {} },
});

const send = (path, { method = 'GET', data } = {}) =>
	apiFetch({
		path: addQueryArgs(
			`${SIMPLYBOOK}/${path}`,
			method === 'GET' ? {} : { nonce: useBookingsGuideStore.getState().nonce },
		),
		method,
		data,
	}).then(
		(answer) => answer?.data,
		(body) => Promise.reject(refusalFrom(body)),
	);

const loadList = (path, shape) =>
	send(path).then((items) =>
		(Array.isArray(items) ? items : []).map((item) => ({
			...shape(item),
			id: Number(item.id),
			name: decodeEntities(String(item.name ?? '')),
			visible: item.is_visible ?? true,
		})),
	);

export const loadServices = () =>
	loadList('services', ({ duration }) => ({ duration: Number(duration) }));

// SimplyBook requires every field on a change, so a changed service sends them all.
export const serviceChanges = (form, was) => {
	const name = form.name.trim();
	const duration = Number(form.duration);
	if (name === was.name && duration === was.duration) return null;
	return { id: was.id, name, duration, visible: was.visible };
};

export const saveService = async (form, was) => {
	const changes = was
		? serviceChanges(form, was)
		: { name: form.name.trim(), duration: Number(form.duration) };
	if (!changes) return;
	const { id, visible = true, ...data } = changes;
	await send(id ? `services/${id}` : 'services', {
		method: id ? 'PUT' : 'POST',
		data: { ...data, is_visible: visible },
	});
};

export const removeService = (id) =>
	send(`services/${id}`, { method: 'DELETE' });

export const loadProviders = () =>
	loadList('providers', ({ email, phone, qty }) => ({
		email: String(email ?? ''),
		phone: String(phone ?? ''),
		qty: Math.max(1, Number(qty) || 1),
	}));

const contactOf = (form) => ({
	name: form.name.trim(),
	email: form.email.trim(),
	phone: form.phone.trim(),
});

export const providerChanges = (form, was) => {
	const typed = contactOf(form);
	if (Object.keys(typed).every((field) => typed[field] === was[field])) {
		return null;
	}
	return { id: was.id, ...typed, qty: was.qty, visible: was.visible };
};

// SimplyBook empties a malformed email instead of refusing it.
const badEmail = (email) => {
	if (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
	// translators: Shown under the email field of a staff member in the AI Agent's bookings setup guide.
	const why = __('That email address doesn’t look right.', 'extendify-local');
	return { message: why, data: { status: 400, errors: { email: [why] } } };
};

export const saveProvider = async (form, was) => {
	const changes = was ? providerChanges(form, was) : contactOf(form);
	if (!changes) return;
	const refused = badEmail(changes.email);
	if (refused) throw refused;
	const { id, visible = true, qty = 1, ...data } = changes;
	await send(id ? `providers/${id}` : 'providers', {
		method: id ? 'PUT' : 'POST',
		data: { ...data, qty, is_visible: visible },
	});
};

export const removeProvider = (id) =>
	send(`providers/${id}`, { method: 'DELETE' });

// SimplyBook refuses to remove its last visible staff member.
export const removable = (providers, provider) =>
	!provider.visible ||
	providers.some((other) => other.visible && other.id !== provider.id);

// SimplyBook's reasons by field are already sentences for the user.
export const refusalOf = (error) =>
	Object.values(error?.data?.errors ?? {})
		.flat()
		.join(' ') ||
	error?.message ||
	'';
