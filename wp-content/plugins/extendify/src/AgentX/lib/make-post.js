import { foundPhotos } from '@agentx/lib/find-photo';
import { libraryPhoto } from '@agentx/lib/library-photo';
import { reportImage } from '@agentx/state/saved-image';
import apiFetch from '@wordpress/api-fetch';

const escaped = (text) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Core keeps an admin's title as HTML, and the post title block prints it as is.
export const plainTitle = (title) =>
	title
		?.replace(/<[^>]*>?/g, '')
		.replace(/[<>]/g, '')
		.trim();

const blockOf = ({ kind, text }) =>
	kind === 'heading'
		? `<!-- wp:heading -->\n<h2 class="wp-block-heading">${escaped(text)}</h2>\n<!-- /wp:heading -->`
		: `<!-- wp:paragraph -->\n<p>${escaped(text)}</p>\n<!-- /wp:paragraph -->`;

// A photo that won't load leaves the post without one, never without the post.
const featuredPhoto = async (photo) => {
	for (const url of await foundPhotos(photo, 'agentx-post')) {
		const media = await libraryPhoto({ url, alt: photo }).catch(() => null);
		if (media) return media;
	}
	return null;
};

export const makePost = async ({ title, content, photo }, step = () => {}) => {
	step('photo');
	const media = photo ? await featuredPhoto(photo) : null;
	step('post');
	const post = await apiFetch({
		path: '/wp/v2/posts',
		method: 'POST',
		data: {
			title: plainTitle(title),
			status: 'draft',
			content: content.map(blockOf).join('\n\n'),
			...(media && { featured_media: media.id }),
		},
	});
	if (media) reportImage({ ...media, uploaded: true });
	return post;
};
