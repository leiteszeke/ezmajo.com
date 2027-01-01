import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

// wp/v2 or extendify/v1
const API_NAMESPACE_RE = /^(?:\/)?(?:wp|extendify)\/v\d+(?:\/|$|\?)/i;

// Core's middleware reads these unparsed itself: per_page=-1 lists and media uploads.
const readsItsOwn = (options) =>
	options.parse === false ||
	/[?&]per_page=-1(?:&|$)/.test(options.path ?? options.url ?? '') ||
	/^\/?wp\/v2\/media(?:\?|$)/.test(options.path ?? '');

const BODY_KEPT = 300;

// An invalid_json report says nothing of what the site sent, so the start of it goes with the error.
export const parsed = async (response) => {
	if (response.status === 204) return null;
	const text = await response.text();
	try {
		return JSON.parse(text);
	} catch {
		throw {
			code: 'invalid_json',
			message: __('The response is not a valid JSON response.'),
			body: text.slice(0, BODY_KEPT),
			status: response.status,
		};
	}
};

const QUERY_ROOT = 'extendify-rest-query-root';

const queryRootKept = () => {
	try {
		return window.sessionStorage.getItem(QUERY_ROOT) === '1';
	} catch {
		return false;
	}
};

let viaQuery = queryRootKept();

const keepQueryRoot = () => {
	viaQuery = true;
	try {
		window.sessionStorage.setItem(QUERY_ROOT, '1');
	} catch {}
};

// The same route through ?rest_route=, which works where a host serves /wp-json/ itself.
const queryUrlOf = (path) => {
	const home = window.extSharedData?.homeUrl;
	if (!home || typeof path !== 'string') return null;
	const [route, query] = path.replace(/^\//, '').split('?');
	return `${home.replace(/\/$/, '')}/?rest_route=/${route}${query ? `&${query}` : ''}`;
};

const viaQueryRoot = (options) => {
	const url = queryUrlOf(options.path);
	return url ? { ...options, url, path: undefined } : options;
};

// An HTML 404 never reached WordPress, whose own REST 404 is JSON, so sending it again is safe.
const hostPage = (error) =>
	error?.code === 'invalid_json' &&
	error.status === 404 &&
	/^\s*</.test(error.body ?? '');

apiFetch.use((options, next) => {
	if (!API_NAMESPACE_RE.test(options.path)) {
		return next(options);
	}

	const headed = {
		...options,
		headers: { ...options?.headers, 'X-Extendify': 'true' },
	};
	const sent = viaQuery ? viaQueryRoot(headed) : headed;
	if (readsItsOwn(options)) return next(sent);

	// Unparsed, an error status throws the raw response; throw its body as apiFetch would.
	const send = (call) =>
		next({ ...call, parse: false }).then(parsed, async (error) => {
			if (typeof error?.text !== 'function') throw error;
			throw await parsed(error);
		});
	return send(sent).catch((error) => {
		if (viaQuery || !hostPage(error) || !queryUrlOf(options.path)) throw error;
		keepQueryRoot();
		return send(viaQueryRoot(headed));
	});
});
