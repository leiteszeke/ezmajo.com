import { apiFetchWithTimeout } from '@auto-launch/functions/helpers';
import { secondLanguageRequest } from '@auto-launch/functions/second-language';
import { recordPluginActivity } from '@shared/api/DataApi';
import { digest } from '@shared/api/digest';
import { enableAutoUpdate } from '@shared/api/wp';
import {
	failedDependencies,
	processWithSecondPass,
} from '@shared/lib/patterns';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

export const getActivePlugins = () =>
	apiFetch({ path: 'extendify/v1/auto-launch/active-plugins' });

export const alreadyActive = (activePlugins, pluginSlug) =>
	activePlugins?.filter((p) => p.includes(pluginSlug))?.length;

const picked = (sitePlugins, slug) =>
	Boolean(sitePlugins?.some(({ wordpressSlug }) => wordpressSlug === slug));

export const withStoreFromPlugins = (siteProfile, sitePlugins) => {
	if (siteProfile.products !== false) return siteProfile;
	return picked(sitePlugins, 'woocommerce')
		? { ...siteProfile, products: 'shopping-cart' }
		: siteProfile;
};

export const siteWants = ({ siteProfile, sitePlugins }) => ({
	store: Boolean(withStoreFromPlugins(siteProfile, sitePlugins).products),
	events:
		siteProfile.events === true || picked(sitePlugins, 'the-events-calendar'),
	courses:
		siteProfile.courses === true ||
		picked(sitePlugins, 'learning-management-system'),
});

// WP unpacks every install through one shared dir; two at once corrupt both.
let installQueue = Promise.resolve();

// Re-installing is not free: WP unpacks before it finds the folder exists.
const installed = new Map();

const enqueue = (task) => {
	const result = installQueue.then(task);
	installQueue = result.catch(() => {});
	return result;
};

const INSTALL_DRAIN_MS = 60_000;

// The install POST has no timeout; uncapped, one stall parks the build.
const waitForInstalls = () => {
	let timer;
	return Promise.race([
		installQueue,
		new Promise((resolve) => {
			timer = setTimeout(resolve, INSTALL_DRAIN_MS);
		}),
	]).finally(() => clearTimeout(timer));
};

const install = async (slug) => {
	const fn = async () => {
		const p = await apiFetch({
			path: '/wp/v2/plugins',
			method: 'POST',
			data: { slug },
		});
		// Unawaited: no timeout on these, and a stall would hold the queue.
		recordPluginActivity({ slug, source: 'auto-launch' });
		enableAutoUpdate(p?.plugin);
		return p;
	};
	try {
		return await fn();
	} catch (error) {
		if (error?.code === 'folder_exists') {
			// Already on disk — fetch its record so the caller can activate it.
			return await getPlugin(slug);
		}
		try {
			return await fn();
		} catch (error) {
			digest({
				error,
				details: {
					source: 'auto-launch',
					caller: 'installPlugin',
					plugin: slug,
				},
			});
			return null;
		}
	}
};

export const installPlugin = (slug) =>
	enqueue(async () => {
		const known = installed.get(slug);
		if (known) return { plugin: known };

		const plugin = await install(slug);
		if (plugin?.plugin) installed.set(slug, plugin.plugin);
		return plugin;
	});

export const getPlugin = async (slug) => {
	const response = await apiFetch({
		path: addQueryArgs('/wp/v2/plugins', { search: slug }),
	});
	return response?.find((p) => p.plugin?.split('/')[0] === slug);
};

// Exact match, not substring: woocommerce-payments would mask a missing woocommerce.
const notActive = (activePlugins, slugs) =>
	slugs.filter(
		(slug) => !activePlugins?.some((path) => path.split('/')[0] === slug),
	);

export const activatePlugin = async (slug) => {
	const fn = (s) =>
		apiFetch({
			path: `/wp/v2/plugins/${s}`,
			method: 'POST',
			data: { status: 'active' },
		});

	try {
		await fn(slug);
		return true;
	} catch (error) {
		// Activation can error after the plugin is active.
		const report = async (e) => {
			const active = await getActivePlugins().catch(() => null);
			const folder = slug.split('/')[0];
			if (active && !notActive(active, [folder]).length) return true;
			digest({
				error: e,
				details: {
					source: 'auto-launch',
					caller: 'activatePlugin',
					plugin: slug,
				},
			});
			return false;
		};
		const found = await getPlugin(slug).catch(() => undefined);
		if (!found?.plugin) return report(error);
		return fn(found.plugin).then(() => true, report);
	}
};

export const ensurePluginsActive = async (slugs) => {
	// Two callers don't await this; a throw here silently skips every install.
	const active = await getActivePlugins().catch((error) => {
		digest({
			error,
			details: { source: 'auto-launch', caller: 'ensurePluginsActive' },
		});
		return [];
	});
	const missing = notActive(active, slugs);
	if (!missing.length) return { failed: [] };

	const onDisk = window.extSharedData?.installedPluginsSlugs ?? [];
	const failed = [];
	for (const slug of missing) {
		try {
			const plugin = onDisk.includes(slug) ? null : await installPlugin(slug);
			const activated = await activatePlugin(plugin?.plugin ?? slug);
			if (!activated) failed.push(slug);
		} catch (_) {
			failed.push(slug);
		}
	}
	return { failed };
};

// PHP can't create forms for plugins activated mid-request.
export const activatePlaceholderDependencies = async (pages) => {
	const slugs = new Set(
		pages
			.flatMap((page) => page.patterns)
			.filter((p) => p.patternReplacementCode && p.pluginDependency)
			.map((p) => p.pluginDependency),
	);
	if (!slugs.size) return;
	await ensurePluginsActive([...slugs]);
};

export const reportInactivePlugins = async (slugs) => {
	// Falling back to an empty list would name every plugin as inactive.
	const active = await getActivePlugins().catch(() => null);
	if (!active) return;

	const inactive = notActive(active, slugs);
	if (!inactive.length) return;

	digest({
		error: { message: `Plugins inactive after launch: ${inactive.join(', ')}` },
		details: {
			source: 'auto-launch',
			caller: 'reportInactivePlugins',
			inactive,
		},
	});
};

export const reportFailedDependencies = (pages) => {
	const patterns = pages.flatMap((page) => page.patterns);
	const failed = [...new Set(failedDependencies(patterns))];
	if (!failed.length) return;

	const errors = Object.fromEntries(
		patterns
			.filter((p) => p.pluginDependencyError)
			.map((p) => [p.pluginDependency, p.pluginDependencyError]),
	);

	digest({
		error: {
			message: `Patterns left static after a failed dependency: ${failed.join(', ')}`,
		},
		details: {
			source: 'auto-launch',
			caller: 'reportFailedDependencies',
			failed,
			errors,
		},
	});
};

// Currently this only processes patterns with placeholders
// by swapping out the placeholders with the actual code
// returns the patterns as blocks with the placeholders replaced
export const replacePlaceholderPatterns = async (patterns) => {
	// Directly replace "blog-section" patterns using their replacement code, skipping the API call
	patterns = patterns.map((pattern) => {
		if (
			pattern.patternTypes.includes('blog-section') &&
			pattern.patternReplacementCode
		) {
			return {
				...pattern,
				code: pattern.patternReplacementCode,
			};
		}
		return pattern;
	});

	const hasPlaceholders = patterns.filter((p) => p.patternReplacementCode);
	if (!hasPlaceholders?.length) return patterns;

	const activePlugins =
		(await getActivePlugins())?.data?.map((path) => path.split('/')[0]) || [];

	const pluginsActivity = patterns
		.filter((p) => p.pluginDependency)
		.map((p) => p.pluginDependency)
		.filter((p) => !activePlugins.includes(p));

	for (const plugin of pluginsActivity) {
		recordPluginActivity({
			slug: plugin,
			source: 'auto-launch',
		});
	}

	let error;
	const attempt = (batch) =>
		processPlaceholders(batch).catch((e) => {
			error = e;
			throw e;
		});
	const processed = await processWithSecondPass(attempt, patterns);
	if (processed !== patterns) return processed;

	// Unmarked, a thrown request ships the dummy form and goes unreported.
	return patterns.map((pattern) =>
		pattern.patternReplacementCode && pattern.pluginDependency
			? {
					...pattern,
					pluginDependencyFailed: true,
					pluginDependencyError: {
						code: error?.code ?? 'request_failed',
						message: error?.message,
					},
				}
			: pattern,
	);
};

// This endpoint installs pattern dependencies from PHP, outside the queue.
export const processPlaceholders = async (patterns) => {
	await waitForInstalls();
	return apiFetch({
		path: '/extendify/v1/shared/process-placeholders',
		method: 'POST',
		data: { patterns },
	});
};

// TranslatePress itself rejects unknown or main-language locales.
export const addSecondLanguage = (locale) =>
	apiFetchWithTimeout(secondLanguageRequest(locale))
		.then(() => true)
		.catch((error) => {
			digest({
				error,
				details: { source: 'auto-launch', caller: 'addSecondLanguage', locale },
			});
			return false;
		});
