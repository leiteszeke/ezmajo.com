import apiFetch from '@wordpress/api-fetch';

const path = '/extendify/v1/assists/domains-recommendations-activities';
const saved = window.extAgentXData?.domainActivities?.state?.activities;
let activities = Array.isArray(saved) ? saved : [];
let saving;
const viewed = new Set();

// The route overwrites the option that Assist shares, so every save sends the whole list.
const save = () =>
	apiFetch({
		path,
		method: 'POST',
		data: { state: JSON.stringify({ state: { activities }, version: 0 }) },
	}).catch(() => {});

export const recordDomainActivity = ({ type, domain }, action) => {
	// The bell opens many times a session, and the option is never trimmed.
	if (action === 'viewed') {
		if (viewed.has(type)) return;
		viewed.add(type);
	}
	activities = [
		...activities,
		{
			domain: domain.toLowerCase(),
			position: 'agent-task',
			type,
			action,
			date: new Date().toISOString(),
		},
	];
	clearTimeout(saving);
	saving = setTimeout(save, 500);
};
