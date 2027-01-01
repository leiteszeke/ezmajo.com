import { ctaActionFor } from './cta-action';
import { templates } from './templates/registry';

export const SLOTS = {
	ADMIN_DASHBOARD: 'admin-dashboard',
	ADMIN_OTHERS: 'admin-others',
	ADMIN_ASSIST: 'admin-assist',
	ADMIN_MODAL: 'admin-modal',
	ADMIN_TOPBAR: 'admin-topbar',
	AGENT_CHAT: 'agent-chat',
	FRONTEND_BOTTOM: 'frontend-bottom',
	FRONTEND_TOPBAR: 'frontend-topbar',
	FRONTEND_MODAL: 'frontend-modal',
	TASK_CENTER: 'task-center',
};

// The Agent draws these itself: a chat suggestion, a row under its bell.
const TEMPLATES = {
	[SLOTS.ADMIN_DASHBOARD]: 'card',
	[SLOTS.ADMIN_OTHERS]: 'card',
	[SLOTS.ADMIN_ASSIST]: 'card',
	[SLOTS.ADMIN_MODAL]: 'pricing',
	[SLOTS.ADMIN_TOPBAR]: 'pill',
	[SLOTS.AGENT_CHAT]: null,
	[SLOTS.FRONTEND_BOTTOM]: 'bar',
	[SLOTS.FRONTEND_TOPBAR]: 'pill',
	[SLOTS.FRONTEND_MODAL]: 'pricing',
	[SLOTS.TASK_CENTER]: null,
};

export const templateFor = (slot) =>
	templates.find(({ id }) => id === TEMPLATES[slot])?.Template ?? null;

// A trial-block modal is the paywall, so without an offer there is nothing to show.
const hasOfferWhenBlocking = (notification) =>
	notification.trigger !== 'trial-block' || Boolean(notification.offer);

// A pill that acts in place needs no href.
const hasPillAction = (notification, href) =>
	Boolean(notification['cta-label'] && (href || ctaActionFor(notification)));

const hasTaskAction = (notification) =>
	Boolean(notification.link && notification['cta-label']);

// Deciding this inside Pill would count a view for a pill that never rendered.
const REQUIREMENTS = {
	[SLOTS.FRONTEND_TOPBAR]: hasPillAction,
	[SLOTS.ADMIN_TOPBAR]: hasPillAction,
	[SLOTS.ADMIN_MODAL]: hasOfferWhenBlocking,
	[SLOTS.FRONTEND_MODAL]: hasOfferWhenBlocking,
	[SLOTS.TASK_CENTER]: hasTaskAction,
};

export const fillsSlot = (slot, notification, href) =>
	REQUIREMENTS[slot]?.(notification, href) ?? true;

// The pill stays as the persistent reminder after the bar or card is dismissed.
const DISMISSAL_EXEMPT = [SLOTS.FRONTEND_TOPBAR, SLOTS.ADMIN_TOPBAR];

const MODALS = [SLOTS.ADMIN_MODAL, SLOTS.FRONTEND_MODAL];

// An undismissable modal is the paywall; a dismissal elsewhere must not lift it.
export const ignoresDismissal = (slot, notification) =>
	DISMISSAL_EXEMPT.includes(slot) ||
	(MODALS.includes(slot) && !notification?.dismissible);
