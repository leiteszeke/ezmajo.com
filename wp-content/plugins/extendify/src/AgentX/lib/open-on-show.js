const open = () => {
	const url = new URL(window.location.href);
	url.searchParams.set('extendify-agent', 'open');
	fetch(url, { redirect: 'manual' });
};

// A prerender may never be shown, so it can't set the open cookie itself.
export const openOnShow = () => {
	if (!window.extAgentXData?.prerendered) return;
	if (document.prerendering) {
		document.addEventListener('prerenderingchange', open, { once: true });
		return;
	}
	// Chrome can show a failed prerender's response with no activation.
	open();
};
