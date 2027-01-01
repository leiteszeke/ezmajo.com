// Feed links go straight into href, where a javascript: URL runs on click.
export const safeHref = (url) => {
	try {
		const { protocol } = new URL(url, window.location.href);
		return ['http:', 'https:'].includes(protocol) ? url : undefined;
	} catch {
		return undefined;
	}
};

// Tour state is admin-writable; blocks a stored javascript: or offsite redirect.
export const sameSiteHref = (url) => {
	const href = safeHref(url);
	if (!href) return undefined;
	return new URL(href, window.location.href).origin === window.location.origin
		? href
		: undefined;
};
