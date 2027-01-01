import {
	GHOST_SMALL,
	GUIDE_CAPTION,
	OUTLINED_SMALL,
	SKELETON,
} from '@agentx/chat/styles';
import { Field } from '@agentx/guide/Field';
import {
	CalendarCheckIcon,
	ClockIcon,
	OpenInNewIcon,
	StorefrontIcon,
	UsersIcon,
} from '@agentx/guide/icons';
import {
	loadProviders,
	loadServices,
	openSimplyBook,
	refusalOf,
	removable,
	removeProvider,
	removeService,
	saveProvider,
	saveService,
} from '@agentx/lib/bookings-guide';
import { useEffect, useId, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

const SimplyBookButton = ({ step }) => (
	<button
		type="button"
		onClick={() => openSimplyBook(step)}
		className={`flex w-fit items-center gap-1.5 ${OUTLINED_SMALL}`}
	>
		<span>
			{
				// translators: Button in the AI Agent's bookings setup guide that opens the user's SimplyBook.me account, already signed in, in a new tab.
				__('Open SimplyBook', 'extendify-local')
			}
		</span>
		<OpenInNewIcon className="size-3.5" />
	</button>
);

const OnSimplyBook = ({ step, children }) => (
	<div className="flex flex-col gap-3">
		<p className="m-0">{children}</p>
		<SimplyBookButton step={step} />
	</div>
);

const Refusal = ({ error }) =>
	error.code === 'limit_reached' ? (
		<span role="alert" className="flex flex-col items-start gap-2">
			<span className="text-agentx-caption text-agentx-alert">
				{
					// translators: Shown in the AI Agent's bookings setup guide when the user's SimplyBook.me plan can't have more staff members. SimplyBook stays as is.
					__('Your SimplyBook plan allows no more staff.', 'extendify-local')
				}
			</span>
			<SimplyBookButton step="team" />
		</span>
	) : (
		<span role="alert" className="text-agentx-caption text-agentx-alert">
			{refusalOf(error) ||
				// translators: Shown in the AI Agent's bookings setup guide when SimplyBook didn't save a change and gave no reason.
				__("Couldn't save that. Please try again.", 'extendify-local')}
		</span>
	);

const minutes = (count) =>
	sprintf(
		// translators: %d is how many minutes a bookable service, like a haircut, takes.
		_n('%d minute', '%d minutes', count, 'extendify-local'),
		count,
	);

const Row = ({ item, caption, canRemove, remove, onEdit, onRemoved }) => {
	const [confirming, setConfirming] = useState(false);
	const [removing, setRemoving] = useState(false);
	const [failed, setFailed] = useState(null);
	const removeItem = async () => {
		setRemoving(true);
		setFailed(null);
		try {
			await remove(item.id);
			onRemoved();
		} catch (error) {
			setFailed(error);
			setRemoving(false);
			setConfirming(false);
		}
	};
	return (
		<li className="flex items-center gap-3 py-2">
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="truncate font-medium">{item.name}</span>
				{caption && (
					<span className={`truncate ${GUIDE_CAPTION}`}>{caption}</span>
				)}
				{failed && <Refusal error={failed} />}
			</span>
			<button
				type="button"
				onClick={onEdit}
				aria-label={sprintf(
					// translators: %s is the name of a service, like Haircut, or of a staff member. Screen reader name of the button that opens its form in the AI Agent's bookings setup guide.
					__('Edit %s', 'extendify-local'),
					item.name,
				)}
				className={GHOST_SMALL}
			>
				{
					// translators: Button beside a service or staff member in the AI Agent's bookings setup guide that opens its form.
					__('Edit', 'extendify-local')
				}
			</button>
			{confirming ? (
				<button
					type="button"
					disabled={removing}
					onClick={removeItem}
					className={`${GHOST_SMALL} text-agentx-guide-danger-ink`}
				>
					{removing
						? // translators: Shown on the button while the AI Agent's bookings setup guide removes a service or staff member.
							__('Removing…', 'extendify-local')
						: // translators: The second press that removes a service or staff member in the AI Agent's bookings setup guide, after Remove was pressed once.
							__('Remove?', 'extendify-local')}
				</button>
			) : (
				<button
					type="button"
					disabled={!canRemove}
					onClick={() => setConfirming(true)}
					aria-label={sprintf(
						// translators: %s is the name of a service, like Haircut, or of a staff member. Screen reader name of the button that removes it in the AI Agent's bookings setup guide; it asks once more first.
						__('Remove %s', 'extendify-local'),
						item.name,
					)}
					title={
						canRemove
							? undefined
							: // translators: Tooltip on the disabled Remove button of the only staff member customers can book in the AI Agent's bookings setup guide.
								__('Customers need someone to book with.', 'extendify-local')
					}
					className={`${GHOST_SMALL} disabled:cursor-not-allowed disabled:opacity-50`}
				>
					{
						// translators: Button beside a service or staff member in the AI Agent's bookings setup guide that deletes it from SimplyBook; it asks once more first.
						__('Remove', 'extendify-local')
					}
				</button>
			)}
		</li>
	);
};

const Form = ({ fields, form, refusal, onChange }) => {
	const box = useRef(null);
	const id = useId();
	useEffect(() => {
		box.current?.querySelector('input')?.focus({ preventScroll: true });
	}, []);
	const errors = refusal?.data?.errors ?? {};
	const onField = fields.some(({ name }) => errors[name]);
	return (
		<div ref={box} className="flex flex-col gap-3">
			{fields.map(({ name, ...props }) => {
				const reason = [errors[name] ?? []].flat().join(' ');
				return (
					<div key={name} className="flex flex-col gap-1">
						<Field
							{...props}
							value={form[name]}
							onChange={(value) =>
								onChange((was) => ({ ...was, [name]: value }))
							}
							aria-invalid={reason ? true : undefined}
							aria-describedby={reason ? `${id}-${name}` : undefined}
						/>
						{reason && (
							<span
								id={`${id}-${name}`}
								role="alert"
								className="text-agentx-caption text-agentx-alert"
							>
								{reason}
							</span>
						)}
					</div>
				);
			})}
			{refusal && !onField && <Refusal error={refusal} />}
		</div>
	);
};

const Skeleton = ({ label }) => (
	<output aria-label={label} className="flex flex-col gap-3">
		{[0, 1].map((row) => (
			<span key={row} className="flex flex-col gap-1.5">
				<span className={`h-4 w-32 ${SKELETON}`} />
				<span className={`h-3 w-16 ${SKELETON}`} />
			</span>
		))}
	</output>
);

const ListStep = ({ kind, loading, values, onChange, onAction }) => {
	const items = values?.[kind.key] ?? [];
	const [form, setForm] = useState(null);
	const [refusal, setRefusal] = useState(null);
	// The footer's Save is set when the form opens, so it reads the typed form here.
	const typed = useRef(null);
	typed.current = form;
	const add = useRef(null);

	const close = () => {
		setForm(null);
		setRefusal(null);
		onAction(null);
		// The Add button exists only once the list replaces the form.
		requestAnimationFrame(() => add.current?.focus());
	};

	const open = (item) => {
		setForm(kind.formOf(item));
		setRefusal(null);
		onAction({
			label: item ? kind.saveLabel() : kind.addLabel(),
			run: async () => {
				try {
					await kind.save(typed.current, item);
				} catch (error) {
					setRefusal(error);
					return;
				}
				// It's already saved; a retry after a failed reread would add it twice.
				const reread = await kind.load().catch(() => null);
				if (reread) onChange({ [kind.key]: reread });
				close();
			},
			cancel: close,
		});
	};

	const empty = !loading && !items.length;
	useEffect(() => {
		if (empty) open(null);
	}, [loading]);

	if (loading) return <Skeleton label={kind.reading()} />;

	if (form) {
		return (
			<Form
				fields={kind.fields()}
				form={form}
				refusal={refusal}
				onChange={setForm}
			/>
		);
	}

	return (
		<div className="flex flex-col gap-3">
			{empty ? (
				<p className="m-0">{kind.empty()}</p>
			) : (
				<ul className="m-0 flex max-h-80 list-none flex-col divide-y divide-agentx-guide-divider overflow-y-auto p-0">
					{items.map((item) => (
						<Row
							key={item.id}
							item={item}
							caption={kind.caption(item)}
							canRemove={kind.removable?.(items, item) ?? true}
							remove={kind.remove}
							onEdit={() => open(item)}
							onRemoved={() =>
								onChange((was) => ({
									[kind.key]: was[kind.key].filter(
										(each) => each.id !== item.id,
									),
								}))
							}
						/>
					))}
				</ul>
			)}
			<button
				ref={add}
				type="button"
				onClick={() => open(null)}
				className={`w-fit ${OUTLINED_SMALL}`}
			>
				{kind.addOpen()}
			</button>
			{kind.note?.()}
		</div>
	);
};

const SERVICES = {
	key: 'services',
	load: loadServices,
	save: saveService,
	remove: removeService,
	formOf: (service) =>
		service
			? { name: service.name, duration: String(service.duration) }
			: { name: '', duration: '' },
	caption: (service) => minutes(service.duration),
	fields: () => [
		{
			name: 'name',
			// translators: Label of a service's name field in the AI Agent's bookings setup guide. A service is what customers book, like a haircut.
			label: __('Service name', 'extendify-local'),
			required: true,
		},
		{
			name: 'duration',
			// translators: Label of the field in the AI Agent's bookings setup guide for how many minutes a service takes.
			label: __('Length in minutes', 'extendify-local'),
			type: 'number',
			inputMode: 'numeric',
			min: 5,
			max: 1435,
			required: true,
		},
	],
	// translators: Read out by screen readers on a step of the AI Agent's bookings setup guide while it reads the services from SimplyBook.
	reading: () => __('Reading your services…', 'extendify-local'),
	// translators: Shown in the AI Agent's bookings setup guide when SimplyBook has no services yet.
	empty: () => __('No services yet. Add your first one.', 'extendify-local'),
	// translators: Button in the AI Agent's bookings setup guide that opens the form for a new service.
	addOpen: () => __('Add a service', 'extendify-local'),
	// translators: Button that adds the new service to SimplyBook in the AI Agent's bookings setup guide.
	addLabel: () => __('Add service', 'extendify-local'),
	// translators: Button that saves the changes to a service in the AI Agent's bookings setup guide.
	saveLabel: () => __('Save service', 'extendify-local'),
	note: () => (
		<p className={`m-0 ${GUIDE_CAPTION}`}>
			<span>
				{
					// translators: In the AI Agent's bookings setup guide. SimplyBook.me is the booking service; its name stays as is.
					__('Prices are set on SimplyBook.me.', 'extendify-local')
				}
			</span>{' '}
			<button
				type="button"
				onClick={() => openSimplyBook('services')}
				className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-agentx-guide-link underline-offset-2 hover:underline text-agentx-caption"
			>
				<span>
					{
						// translators: Link in the AI Agent's bookings setup guide that opens the services page of the user's SimplyBook.me account, signed in, in a new tab.
						__('Set prices', 'extendify-local')
					}
				</span>
				<OpenInNewIcon className="size-3.5" />
				<span className="sr-only">
					{__('(opens in a new tab)', 'extendify-local')}
				</span>
			</button>
		</p>
	),
};

const TEAM = {
	key: 'providers',
	load: loadProviders,
	save: saveProvider,
	remove: removeProvider,
	removable,
	formOf: (provider) => ({
		name: provider?.name ?? '',
		email: provider?.email ?? '',
		phone: provider?.phone ?? '',
	}),
	caption: (provider) =>
		[provider.email, provider.phone].filter(Boolean).join(' · '),
	fields: () => [
		{
			name: 'name',
			// translators: Label of a staff member's name field in the AI Agent's bookings setup guide.
			label: __('Name', 'extendify-local'),
			required: true,
		},
		{
			name: 'email',
			// translators: Label of a staff member's email field in the AI Agent's bookings setup guide.
			label: __('Email', 'extendify-local'),
			type: 'email',
			autoComplete: 'off',
		},
		{
			name: 'phone',
			// translators: Label of a staff member's phone number field in the AI Agent's bookings setup guide.
			label: __('Phone', 'extendify-local'),
			type: 'tel',
			autoComplete: 'off',
		},
	],
	// translators: Read out by screen readers on a step of the AI Agent's bookings setup guide while it reads the staff from SimplyBook.
	reading: () => __('Reading your team…', 'extendify-local'),
	// translators: Shown in the AI Agent's bookings setup guide when SimplyBook has no staff members yet.
	empty: () => __('No staff yet. Add the first one.', 'extendify-local'),
	// translators: Button in the AI Agent's bookings setup guide that opens the form for a new staff member.
	addOpen: () => __('Add a staff member', 'extendify-local'),
	// translators: Button that adds the new staff member to SimplyBook in the AI Agent's bookings setup guide.
	addLabel: () => __('Add staff member', 'extendify-local'),
	// translators: Button that saves the changes to a staff member in the AI Agent's bookings setup guide.
	saveLabel: () => __('Save staff member', 'extendify-local'),
};

const ServicesStep = (props) => <ListStep kind={SERVICES} {...props} />;
const TeamStep = (props) => <ListStep kind={TEAM} {...props} />;

const nextLabel = () =>
	// translators: Button that finishes a step of the AI Agent's bookings setup guide and moves on to the next one.
	__('Next', 'extendify-local');

export const BOOKINGS_STEPS = [
	{
		id: 'services',
		Icon: CalendarCheckIcon,
		// translators: A step of the AI Agent's bookings setup guide. Services are what customers book, like a haircut.
		title: () => __('Set up your services', 'extendify-local'),
		description: () =>
			// translators: Under a step of the AI Agent's bookings setup guide.
			__('Add, change or remove what customers book.', 'extendify-local'),
		Tool: ServicesStep,
		// Each item saves as its form closes; Next saves nothing.
		load: async () => ({ services: await loadServices() }),
		action: nextLabel,
	},
	{
		id: 'team',
		Icon: UsersIcon,
		// translators: A step of the AI Agent's bookings setup guide. The team are the staff customers book with.
		title: () => __('Add your team', 'extendify-local'),
		description: () =>
			// translators: Under a step of the AI Agent's bookings setup guide.
			__('The people customers book with.', 'extendify-local'),
		Tool: TeamStep,
		load: async () => ({ providers: await loadProviders() }),
		action: nextLabel,
	},
	{
		id: 'details',
		Icon: StorefrontIcon,
		// translators: A step of the AI Agent's bookings setup guide.
		title: () => __('Add your business details', 'extendify-local'),
		description: () =>
			// translators: Under a step of the AI Agent's bookings setup guide.
			__('Your business name and address.', 'extendify-local'),
		Tool: () => (
			<OnSimplyBook step="details">
				{
					// translators: On a step of the AI Agent's bookings setup guide. SimplyBook.me is the booking service; its name stays as is.
					__(
						'These are set on SimplyBook.me. Add them there, then come back here.',
						'extendify-local',
					)
				}
			</OnSimplyBook>
		),
		action: nextLabel,
	},
	{
		id: 'hours',
		Icon: ClockIcon,
		// translators: A step of the AI Agent's bookings setup guide.
		title: () => __('Set your opening hours', 'extendify-local'),
		description: () =>
			// translators: Under a step of the AI Agent's bookings setup guide.
			__('The days and times customers can book.', 'extendify-local'),
		Tool: () => (
			<OnSimplyBook step="hours">
				{
					// translators: On a step of the AI Agent's bookings setup guide. SimplyBook.me is the booking service; its name stays as is.
					__(
						'Opening hours are set on SimplyBook.me. Set them there, then come back here.',
						'extendify-local',
					)
				}
			</OnSimplyBook>
		),
		action: () =>
			// translators: Button on the last step of the AI Agent's bookings setup guide that ends the guide.
			__('Finish', 'extendify-local'),
	},
];
