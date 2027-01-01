import apiFetch from '@wordpress/api-fetch';
import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

// Overlapping POSTs can land out of order and bring back a dismissed card.
let unsavedCards;
let saving = false;

const save = async () => {
	saving = true;
	while (unsavedCards) {
		const cards = unsavedCards;
		unsavedCards = undefined;
		try {
			await apiFetch({
				path: '/extendify/v1/shared/update-user-meta',
				method: 'POST',
				data: { option: 'notification_state', value: { cards } },
			});
		} catch {}
	}
	saving = false;
};

const storage = {
	setItem: (_name, store) => {
		unsavedCards = store.state.cards;
		if (!saving) return save();
	},
};

const now = () => new Date().toISOString();

const merge = (cards, slug, changes) => ({
	...cards,
	[slug]: { ...cards[slug], ...changes },
});

const state = (set, get) => ({
	// A per-view log would grow with every admin screen and ship in every page.
	cards: { ...(window.extSharedData?.notificationState?.cards ?? {}) },
	isDismissedBanner: (slug) => Boolean(get().cards[slug]?.dismissedAt),
	dismissBanner: (slug) => {
		if (get().isDismissedBanner(slug)) return;
		set((current) => ({
			cards: merge(current.cards, slug, { dismissedAt: now() }),
		}));
	},
	restoreBanner: (slug) => {
		if (!get().isDismissedBanner(slug)) return;
		set((current) => {
			const { dismissedAt: _, ...card } = current.cards[slug];
			return { cards: { ...current.cards, [slug]: card } };
		});
	},
	recordNotificationView: (slug) => {
		set((current) => {
			const card = current.cards[slug];
			return {
				cards: merge(current.cards, slug, {
					views: (card?.views ?? 0) + 1,
					firstSeenAt: card?.firstSeenAt ?? now(),
					lastSeenAt: now(),
				}),
			};
		});
	},
	recordNotificationClick: (slug) => {
		set((current) => {
			const card = current.cards[slug];
			return {
				cards: merge(current.cards, slug, {
					clicks: (card?.clicks ?? 0) + 1,
					firstClickedAt: card?.firstClickedAt ?? now(),
					lastClickedAt: now(),
				}),
			};
		});
	},
});

export const useNotificationsStore = create(
	persist(devtools(state, { name: 'Extendify Notifications' }), {
		name: 'extendify-notifications',
		storage,
		skipHydration: true,
	}),
);
