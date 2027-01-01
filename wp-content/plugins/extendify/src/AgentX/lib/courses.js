import { showSaved } from '@agentx/lib/settings';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

const COURSE = '/extendify/v1/agentx/course';

export const loadCourse = (id) =>
	apiFetch({ path: addQueryArgs(COURSE, { id }) });

export const updateCourse = async (id, data) => {
	const course = await apiFetch({
		path: COURSE,
		method: 'POST',
		data: { id, ...data },
	});
	await showSaved();
	return course;
};

export const setCourseImage = (id, image) =>
	updateCourse(id, { image: image.id });
