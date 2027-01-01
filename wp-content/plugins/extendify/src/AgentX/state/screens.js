import apiFetch from '@wordpress/api-fetch';
import { create } from 'zustand';

// The site's pages and dashboard screens the agent may open; a plugin installed in the chat adds screens.
export const useScreensStore = create(() => ({
	screens: window.extAgentXData?.screens ?? [],
	// Titles of pages not published yet, which a menu link can't show.
	drafts: window.extAgentXData?.drafts ?? [],
}));

// Without it, a page the chat just made or published reads as missing until a reload.
export const refreshScreens = () =>
	apiFetch({ path: '/extendify/v1/agentx/screens' })
		.then(({ screens, drafts }) =>
			useScreensStore.setState({ screens, drafts }),
		)
		.catch(() => {});
