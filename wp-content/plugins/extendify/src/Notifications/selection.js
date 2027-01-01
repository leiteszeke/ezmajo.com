import { availableNotifications } from './available';
import { ignoresDismissal } from './slots';
import { useNotificationsStore } from './state';

export const notificationsIn = (
	slot,
	notifications = availableNotifications(),
) => notifications.filter((item) => (item?.slots ?? []).includes(slot));

export const notificationFor = (slot, notifications) => {
	const { isDismissedBanner } = useNotificationsStore.getState();
	return (
		notificationsIn(slot, notifications).find(
			(item) => ignoresDismissal(slot, item) || !isDismissedBanner(item.slug),
		) ?? null
	);
};
