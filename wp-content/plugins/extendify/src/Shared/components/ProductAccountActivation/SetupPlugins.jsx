import {
	Description,
	DialogTitle,
	Field,
	Input,
	Label,
} from '@headlessui/react';
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, _n } from '@wordpress/i18n';
import { check, chevronRight, external, Icon } from '@wordpress/icons';
import { isEmail } from '@wordpress/url';
import classNames from 'classnames';

export const SetupPlugins = ({
	plugins,
	setPlugins,
	handleCreateAccounts,
	email,
	setEmail,
	handleClose,
	marketingConsent,
	setMarketingConsent,
	termsAgreed,
	setTermsAgreed,
}) => {
	const offeredCount = plugins.length;
	const isCreateAccountsEnabled =
		isEmail(email) && termsAgreed && plugins?.some((plugin) => plugin.selected);

	const togglePlugin = (pluginTitle) => {
		setPlugins(
			plugins?.map((plugin) => {
				if (plugin.title !== pluginTitle) {
					return plugin;
				}

				return {
					...plugin,
					selected: !plugin?.selected,
				};
			}),
		);
	};

	return (
		<div className="flex flex-col min-h-0 overflow-y-auto px-4 py-6 md:py-10 md:px-16">
			<div className="max-md:min-h-20 max-md:overflow-y-auto mb-5 md:mb-8">
				<DialogTitle className="text-2xl font-semibold text-center text-gray-900 mb-5 md:mb-10 font-sans">
					{_n(
						"Almost done! Let's finish setting up your plugin",
						"Almost done! Let's finish setting up your plugins",
						offeredCount,
						'extendify-local',
					)}
				</DialogTitle>

				<div className="space-y-3">
					{plugins?.map((plugin) => {
						const isSelected = plugin.selected;
						return (
							<div
								key={plugin.title}
								className={classNames(
									'w-full flex items-center gap-3 p-3 md:gap-4 md:p-4 rounded-lg border-2 text-left transition-colors',
									isSelected
										? 'border-[#1A5130] bg-[#1A5130]/5'
										: 'border-gray-300 bg-white hover:border-gray-400',
								)}
							>
								<div className="shrink-0 self-baseline">
									<img
										alt=""
										src={plugin.image}
										className="w-8 h-8 rounded-full"
									/>
								</div>
								<div className="flex-1 min-w-0">
									<div className="font-semibold text-gray-900 mb-1">
										{plugin.title}
									</div>
									<PluginDescription plugin={plugin} />
								</div>
								<Icon
									icon={check}
									onClick={() => togglePlugin(plugin.title)}
									className={classNames(
										'shrink-0 rounded-full transition-colors cursor-pointer',
										isSelected
											? 'bg-[#1A5130] fill-white'
											: 'bg-gray-200 fill-transparent',
									)}
								/>
							</div>
						);
					})}
				</div>
			</div>

			<div className="shrink-0">
				<Field className="mb-5 md:mb-8">
					<Label className="block text-sm font-medium text-gray-900 mb-2">
						{__('Email address', 'extendify-local')}
					</Label>
					<Input
						required
						type="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						placeholder="admin@example.com"
						className="bg-white text-gray-900 w-full px-4 py-3 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-extendify-main focus:border-transparent"
					/>
					<Description className="mt-2 text-xss text-gray-700">
						{_n(
							'This email will be used to create an account with the selected plugin provider. Form protected by reCAPTCHA.',
							'This email will be used to create accounts with the selected plugin providers. Form protected by reCAPTCHA.',
							offeredCount,
							'extendify-local',
						)}
					</Description>
				</Field>

				<label className="flex items-start gap-3 mb-4 cursor-pointer">
					<input
						type="checkbox"
						checked={termsAgreed}
						onChange={(e) => setTermsAgreed(e.target.checked)}
						className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-extendify-main focus:ring-extendify-main"
					/>
					<span className="text-xs/relaxed text-gray-700">
						{_n(
							'I agree to create an account with the selected provider using my email address, and to their applicable Terms of Service.',
							'I agree to create accounts with the selected providers using my email address, and to their applicable Terms of Service.',
							offeredCount,
							'extendify-local',
						)}
					</span>
				</label>

				<label className="flex items-start gap-3 mb-5 md:mb-8 cursor-pointer">
					<input
						type="checkbox"
						checked={marketingConsent}
						onChange={(e) => setMarketingConsent(e.target.checked)}
						className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-extendify-main focus:ring-extendify-main"
					/>
					<span className="text-xs/relaxed text-gray-700">
						{_n(
							'I wish to receive communications about news and/or promotions from the selected provider.',
							'I wish to receive communications about news and/or promotions from selected providers.',
							offeredCount,
							'extendify-local',
						)}
					</span>
				</label>

				<div className="flex items-center gap-4">
					<button
						type="button"
						onClick={() => handleClose()}
						className="px-4 md:px-6 py-3 text-base font-medium text-gray-900 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-extendify-main"
					>
						{__('No thanks', 'extendify-local')}
					</button>
					<button
						type="button"
						onClick={handleCreateAccounts}
						disabled={!isCreateAccountsEnabled}
						className={classNames(
							'ml-auto px-4 md:px-6 py-3 text-base font-medium text-white bg-extendify-main rounded-lg hover:bg-extendify-main-dark focus:outline-none focus:ring-2 focus:ring-extendify-main focus:ring-offset-2 flex items-center gap-2',
							{ 'cursor-not-allowed opacity-50': !isCreateAccountsEnabled },
						)}
					>
						{_n(
							'Create account',
							'Create accounts',
							offeredCount,
							'extendify-local',
						)}
						<Icon
							size={22}
							icon={chevronRight}
							className="fill-white max-md:hidden"
						/>
					</button>
				</div>
			</div>
		</div>
	);
};

const PluginDescription = ({ plugin }) => {
	const text = useRef(null);
	const [expanded, setExpanded] = useState(false);
	const [overflows, setOverflows] = useState(false);

	useLayoutEffect(() => {
		if (expanded) return;
		const element = text.current;
		const measure = () =>
			setOverflows(element.scrollHeight > element.clientHeight);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	}, [expanded]);

	const showMore = overflows && !expanded;

	return (
		<>
			<div
				ref={text}
				className={classNames('text-sm text-gray-700', {
					'max-md:line-clamp-2': !expanded,
				})}
			>
				{plugin.description}{' '}
				{plugin.termOfServiceLink && (
					<TermsLink
						href={plugin.termOfServiceLink}
						className="max-md:hidden"
					/>
				)}
			</div>
			{(showMore || plugin.termOfServiceLink) && (
				<div className="md:hidden flex flex-wrap items-center gap-x-3 text-sm">
					{showMore && (
						<button
							type="button"
							onClick={() => setExpanded(true)}
							className="font-medium text-gray-900 underline"
						>
							{
								// translators: Button under a plugin's shortened description that shows the full text.
								__('More', 'extendify-local')
							}
						</button>
					)}
					{plugin.termOfServiceLink && (
						<TermsLink href={plugin.termOfServiceLink} />
					)}
				</div>
			)}
		</>
	);
};

const TermsLink = ({ href, className }) => (
	<a
		href={href}
		onClick={(e) => e.stopPropagation()}
		target="_blank"
		rel="noopener noreferrer"
		className={classNames('text-gray-900 underline hover:underline', className)}
	>
		{__('Term of Service', 'extendify-local')}
		<Icon icon={external} size={18} className="ml-0.5 inline" />
	</a>
);
