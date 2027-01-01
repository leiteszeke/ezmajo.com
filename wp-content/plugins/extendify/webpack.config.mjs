import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/postcss';
import config from '@wordpress/scripts/config/webpack.config.js';
import CaseSensitivePathsPlugin from 'case-sensitive-paths-webpack-plugin';
import { CleanWebpackPlugin } from 'clean-webpack-plugin';
import CopyPlugin from 'copy-webpack-plugin';
import MiniCSSExtractPlugin from 'mini-css-extract-plugin';
import postcssPrefixSelector from 'postcss-prefix-selector';
import webpack from 'webpack';
import { WebpackAssetsManifest } from 'webpack-assets-manifest';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const entriesOf = (group, seen = new Set()) => {
	if (seen.has(group)) return [];
	seen.add(group);
	if (group.isInitial()) return [group.name];
	return [...group.parentsIterable].flatMap((parent) =>
		entriesOf(parent, seen),
	);
};

// Every Extendify page loads the vendor chunk, and only the AgentX shell needs these.
const onlyInAgentX = (module, chunkGraph) =>
	[...chunkGraph.getModuleChunksIterable(module)].every((chunk) =>
		[...chunk.groupsIterable].every((group) =>
			entriesOf(group).every((entry) => entry === 'extendify-agentx'),
		),
	);

// Override PostCSS configuration
const filePrefixes = {
	library: 'div.extendify-library',
	launch: 'div.extendify-launch',
	'auto-launch': 'div.extendify-auto-launch',
	assist: '.extendify-assist',
	notifications: '.extendify-notifications',
	'help-center': '.extendify-help-center',
	draft: '.extendify-draft',
	'page-creator': '.extendify-page-creator',
	shared: '.extendify-shared',
	agent: '.extendify-agent',
	agentx: '.extendify-agentx',
	recommendations: '.extendify-recommendations',
	// Scoped so Tailwind's preflight doesn't clobber the host theme's typography.
	// Class is set on the portal root in src/QuickEdit/quick-edit.jsx.
	'quick-edit': 'div.extendify-quick-edit',
	toolbar: '.extendify-toolbar',
	// Chrome only: the canvas inside wears the auto-launch wrapper.
	designer: 'div.extendify-designer',
};
const loader = config.module.rules
	.find(({ test }) => test?.toString()?.includes('css'))
	.use.find(({ loader }) => loader?.includes('postcss-loader'));

loader.options.postcssOptions.plugins = [
	postcssPrefixSelector({
		transform(_prefix, selector, _prefixedSelector, filePath, rule) {
			if (/node_modules/.test(filePath)) return selector;

			const prev = rule.prev();
			if (prev?.type === 'comment' && prev.text.trim() === 'no-prefix') {
				return `__no-prefix__ ${selector}`;
			}
			return selector;
		},
	}),
	tailwindcss(),
	postcssPrefixSelector({
		prefix: ':root',
		transform(prefix, selector, prefixedSelector, filePath) {
			if (/node_modules/.test(filePath)) return selector;

			// Handle comment exceptions
			if (selector.startsWith('__no-prefix__')) {
				return selector.replace('__no-prefix__ ', '');
			}

			// Scoped to the specific file prefix
			const pre = Object.entries(filePrefixes).find(([key]) =>
				filePath.toLowerCase().endsWith(`/${key.replace(/-/g, '')}/${key}.css`),
			)?.[1];
			if (!pre) return selector;
			if (/^(html|body|:root|:host)/.test(selector)) {
				return selector.replace(/^([^\s]*)/, `$1 ${pre}`);
			}

			// Swap out the prefix
			return prefixedSelector.replaceAll(prefix, pre);
		},
	}),
];

/** @type {import('webpack').Configuration} */
export default {
	...config,
	plugins: [
		...config.plugins,
		new CaseSensitivePathsPlugin(),
		// The Agent highlights JSON only; the rest are unused grammar chunks.
		new webpack.ContextReplacementPlugin(
			/microlighter[\\/]dist[\\/]grammars$/,
			/json\.js$/,
		),
		new CleanWebpackPlugin(),
		new CopyPlugin({
			patterns: [
				{
					from: 'src/Library/utility-minimum.css',
					to: 'utility-minimum.css',
				},
			],
		}),
		new WebpackAssetsManifest({
			output: resolve(process.cwd(), 'public/build/manifest.json'),
			publicPath: true,
			writeToDisk: true,
			customize: (entry) => ({
				...entry,
				value: entry.value.replace('-rtl.css', '.css'),
			}),
		}),
		new MiniCSSExtractPlugin({ filename: '[name]-[chunkhash].css' }),
	],
	resolve: {
		...config.resolve,
		alias: {
			...config.resolve.alias,
			'@library': resolve(__dirname, 'src/Library'),
			'@page-creator': resolve(__dirname, 'src/PageCreator'),
			'@launch': resolve(__dirname, 'src/Launch'),
			'@auto-launch': resolve(__dirname, 'src/AutoLaunch'),
			'@assist': resolve(__dirname, 'src/Assist'),
			'@notifications': resolve(__dirname, 'src/Notifications'),
			'@help-center': resolve(__dirname, 'src/HelpCenter'),
			'@draft': resolve(__dirname, 'src/Draft'),
			'@shared': resolve(__dirname, 'src/Shared'),
			'@agent': resolve(__dirname, 'src/Agent'),
			'@agentx': resolve(__dirname, 'src/AgentX'),
			'@quick-edit': resolve(__dirname, 'src/QuickEdit'),
			'@recommendations': resolve(__dirname, 'src/Recommendations'),
			'@toolbar': resolve(__dirname, 'src/Toolbar'),
			'@designer': resolve(__dirname, 'src/Designer'),
			'@constants': resolve(__dirname, 'src/constants.js'),
		},
	},
	entry: {
		'extendify-library': './src/Library/library.js',
		'extendify-page-creator': './src/PageCreator/page-creator.js',
		'extendify-launch': './src/Launch/launch.js',
		'extendify-auto-launch': './src/AutoLaunch/auto-launch.js',
		'extendify-assist-page': './src/Assist/page.js',
		'extendify-notifications': './src/Notifications/notifications.js',
		'extendify-help-center': './src/HelpCenter/help-center.js',
		'extendify-draft': './src/Draft/app.js',
		'extendify-shared': './src/Shared/shared.js',
		'extendify-agent': './src/Agent/agent.js',
		'extendify-agentx': './src/AgentX/agentx.js',
		'extendify-quick-edit': './src/QuickEdit/quick-edit.jsx',
		'extendify-recommendations': './src/Recommendations/recommendations.js',
		'extendify-toolbar': './src/Toolbar/toolbar.js',
	},
	output: {
		filename: '[name]-[chunkhash].js',
		path: resolve(process.cwd(), 'public/build'),
	},
	optimization: {
		...config.optimization,
		runtimeChunk: {
			name: 'extendify-runtime',
		},
		splitChunks: {
			cacheGroups: {
				vendor: {
					// microlighter loads only when a tool step opens.
					test: (module, { chunkGraph }) =>
						/[\\/]node_modules[\\/]/.test(module.resource) &&
						!/[\\/]node_modules[\\/]microlighter[\\/]/.test(module.resource) &&
						!onlyInAgentX(module, chunkGraph),
					name: 'extendify-vendors',
					chunks: 'all',
					enforce: true,
					priority: 1,
				},
				common: {
					name: 'extendify-common',
					// Hoisting a stylesheet two entries share drops the file the PHP enqueues.
					test: (module) => module.type !== 'css/mini-extract',
					minChunks: 2,
					chunks: 'all',
					priority: 0,
					reuseExistingChunk: true,
					enforce: true,
				},
			},
		},
	},
};
