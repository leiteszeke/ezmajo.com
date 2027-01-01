import { sectionSlug, updatePage } from '@auto-launch/functions/pages';
import { AI_HOST } from '@constants';
import { reqDataBasics } from '@shared/lib/data';
import { getBlockContent, parse } from '@wordpress/blocks';
import { escapeAttribute } from '@wordpress/escape-html';

const { homeUrl } = window.extSharedData;
const buttonRegex = /href="(#extendify-[\w-]+)"/gi;
const pagesWithButtons = (p) => p?.content?.raw?.match(buttonRegex);

// The link comes from a URL param or the model, and a javascript: one would run for every visitor.
export const ctaLink = (link) => {
	if (typeof link !== 'string' || !link) return '#';
	if (link.startsWith('#')) return escapeAttribute(link);
	try {
		const url = new URL(link);
		return ['http:', 'https:'].includes(url.protocol)
			? escapeAttribute(url.href)
			: '#';
	} catch {
		return '#';
	}
};

export const updateButtonLinks = async (
	wpPages,
	pluginPages,
	headerCode = '',
	extrasPartContent = null,
) => {
	// Fetch active plugins after installing plugins
	const contactPageSlug = wpPages.find(({ originalSlug }) =>
		originalSlug?.startsWith('contact'),
	)?.slug;

	const patternsToProcess = wpPages
		// Look for pages with links
		.filter(pagesWithButtons)
		.map(({ content }) => {
			// 1. Convert to individual blocks
			return (
				parse(content.raw || '')
					// 2. Convert back to HTML
					.map((b) => getBlockContent(b))
					// 3. Filter only blocks with links
					.filter((b) => b.match(buttonRegex))
					.join('')
				// TODO: Filter out patterns from pages that have identical buttons?
			);
		});

	if (headerCode?.match(buttonRegex)) {
		patternsToProcess.push(headerCode);
	}
	if (extrasPartContent?.match(buttonRegex)) {
		patternsToProcess.push(extrasPartContent);
	}

	// Collect the page slugs to share with the server
	const availablePages = wpPages
		.concat(pluginPages)
		.filter(({ slug }) => !slug.startsWith('home'))
		.map(({ slug }) => `/${slug}`);

	// Fetch the links from the server. If a request fails, ignore it.
	const suggestedLinks = (
		await Promise.allSettled(
			patternsToProcess.map(
				(pageContent) =>
					getLinkSuggestions({ pageContent, availablePages }) || {},
			),
		)
	)
		.filter((r) => r.status === 'fulfilled')
		.map((r) => r.value?.suggestedLinks || [])
		// Combine all suggested links
		.reduce((acc, link) => {
			for (const key in link) {
				acc[key] = link[key];
			}
			return acc;
		}, {});

	const linkKeys = Object.keys(suggestedLinks)
		.filter((k) =>
			// Remove links sent back that aren't in the availablePages
			availablePages.includes(`/${suggestedLinks[k].replace(/^\//, '')}`),
		)
		.map((v) => `\\"${v}\\"`)
		.join('|');

	// Replace links and update the pages. Failed pages get ignored.
	const newPages = (
		await Promise.allSettled(
			wpPages.filter(pagesWithButtons).map((p) => {
				// We want to match \"extendify-cta\" exactly inside the href
				// So we need to look for the quotes, then replace with the quotes
				const content = linkKeys
					? p.content.raw.replace(new RegExp(linkKeys, 'g'), (match) => {
							if (!match || suggestedLinks.length === 0) return '';

							const link = suggestedLinks[match.replace(/"/g, '')];
							// if the link points to the current page or '/'
							// we should link to the contact page (or default to '/')
							if ([p.slug, `/${p.slug}`, '/'].includes(link))
								return `"${homeUrl}/${contactPageSlug ?? ''}"`;

							// The server once sent back slugs without the /
							// so we need to check
							return `"${homeUrl}/${link.replace(/^\//, '')}"`;
						})
					: p.content.raw.replace(new RegExp(buttonRegex, 'g'), (match) => {
							return match ? 'href="#"' : '';
						});
				return updatePage({ id: p.id, content });
			}),
		)
	)
		.filter((r) => r.status === 'fulfilled')
		.map((r) => r.value);

	const rewriteButtonHref = (code) =>
		linkKeys
			? code.replace(new RegExp(linkKeys, 'g'), (match) => {
					const link = suggestedLinks[match.replace(/"/g, '')];
					if (link === '/') return `"${homeUrl}/${contactPageSlug ?? ''}"`;
					return `"${homeUrl}/${link.replace(/^\//, '')}"`;
				})
			: code.replace(new RegExp(buttonRegex, 'g'), 'href="#"');

	const updatedHeaderCode = rewriteButtonHref(headerCode);
	const updatedExtrasPartContent =
		extrasPartContent != null ? rewriteButtonHref(extrasPartContent) : null;

	const updatedPages = wpPages
		// Add the new pages into the wpPages array
		.map((p) => newPages.find(({ id }) => id === p.id) || p)
		// Also include the originalSlug from wpPages
		.map((p) => {
			const { originalSlug } = wpPages.find(({ id }) => id === p.id) || {};
			return { ...p, originalSlug };
		});

	return {
		wpPages: updatedPages,
		headerCode: updatedHeaderCode,
		extrasPartContent: updatedExtrasPartContent,
	};
};

export const updateSinglePageLinksToSections = async (
	wpPages,
	pages,
	options,
	headerCode = '',
	extrasPartContent = null,
) => {
	let homePageContent = wpPages?.[0]?.content?.raw;
	if (!homePageContent) return { wpPages, headerCode, extrasPartContent };
	const { objective, pluginPageSlugs, landingPageCTALink } = options;
	const rewriteHref = (code, replacement) =>
		code != null
			? code.replaceAll(/href="(#extendify-[\w|-]+)"/gi, replacement)
			: code;

	/**
	 * Special case handling for landing page sites.
	 *
	 * For landing pages, all internal navigation links are either replaced with
	 * a single, provided CTA link, or set to '#' if no CTA link is provided.
	 * This function updates the home page content and returns the updated pages array.
	 */
	if (objective === 'landing-page') {
		// A function, so a `$&` in the link isn't read as a replacement pattern.
		const ctaHref = () => `href="${ctaLink(landingPageCTALink)}"`;
		wpPages[0] = updatePage({
			id: wpPages[0].id,
			content: homePageContent.replaceAll(
				/href="(#extendify-[\w|-]+)"/gi,
				ctaHref,
			),
		});

		return {
			wpPages,
			headerCode: headerCode.replaceAll(
				/href="(#extendify-[\w|-]+)"/gi,
				ctaHref,
			),
			extrasPartContent: rewriteHref(extrasPartContent, ctaHref),
		};
	}

	// get all the patterns that we have in the home page
	const sectionSlugs = pages?.[0]?.patterns
		?.filter((pattern) => pattern?.patternTypes?.[0] !== 'hero-header')
		?.map(sectionSlug)
		?.filter(Boolean);

	const createdPages =
		pages
			?.filter((page) => page.slug !== 'home')
			?.map((page) => page.slug)
			?.filter(Boolean) ?? [];

	const allAvailablePages = (sectionSlugs ?? []).concat(pluginPageSlugs);
	if (!allAvailablePages.length) {
		wpPages[0] = updatePage({
			id: wpPages[0].id,
			content: homePageContent.replaceAll(
				/href="(#extendify-[\w|-]+)"/gi,
				'href="#"',
			),
		});
		return {
			wpPages,
			headerCode: headerCode.replaceAll(
				/href="(#extendify-[\w|-]+)"/gi,
				'href="#"',
			),
			extrasPartContent: rewriteHref(extrasPartContent, 'href="#"'),
		};
	}

	// get the suggested links from the AI and send both the patterns and the plugin pages.
	const { suggestedLinks } =
		(await getLinkSuggestions({
			pageContent: [homePageContent, headerCode, extrasPartContent]
				.filter(Boolean)
				.join('\n'),
			availablePages: allAvailablePages,
		})) || {};

	// replace the links
	let updatedHeaderCode = headerCode;
	let updatedExtrasPartContent = extrasPartContent;
	homePageContent = Object.keys(suggestedLinks ?? {}).reduce((content, key) => {
		const slug = suggestedLinks[key];

		if (!slug) return content;

		const newLink = pluginPageSlugs.concat(createdPages).includes(slug)
			? `"${homeUrl}/${slug}"`
			: `"${homeUrl}/#${slug}"`;

		updatedHeaderCode = updatedHeaderCode.replaceAll(`"${key}"`, newLink);
		if (updatedExtrasPartContent != null) {
			updatedExtrasPartContent = updatedExtrasPartContent.replaceAll(
				`"${key}"`,
				newLink,
			);
		}
		return content.replaceAll(`"${key}"`, newLink);
	}, homePageContent);

	// Update the first page by replacing the buttons urls with the new slug
	wpPages[0] = updatePage({
		id: wpPages[0].id,
		content: homePageContent,
	});

	return {
		wpPages,
		headerCode: updatedHeaderCode,
		extrasPartContent: updatedExtrasPartContent,
	};
};

const getLinkSuggestions = async ({ pageContent, availablePages }) => {
	try {
		const response = await fetch(`${AI_HOST}/api/link-pages`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				...reqDataBasics,
				pageContent,
				availablePages,
			}),
		});
		if (!response.ok) throw new Error('Bad response from server');
		return await response.json();
	} catch (_error) {
		// fail gracefully
		return {};
	}
};
