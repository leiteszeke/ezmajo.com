import { CAPTION } from '@agentx/chat/styles';
import { BOOKINGS_STEPS } from '@agentx/guide/bookings/steps';
import { progressOf, Ring, Step, useGuideEvents } from '@agentx/guide/Guide';
import { CalendarCheckIcon } from '@agentx/guide/icons';
import { markBookingsDone, refreshBookings } from '@agentx/lib/bookings-guide';
import { track } from '@agentx/lib/track';
import { useBookingsGuideStore } from '@agentx/state/bookings-guide';
import { useEffect, useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

// The build's suggested services and placeholder staff count only once the user passes them.
const DETECTED = ['details'];

export const bookingsStepDone = ({ steps = {}, has = {} }, id) =>
	steps[id] === 'done' || (DETECTED.includes(id) && Boolean(has[id]));

// The last step's button ends it, even with steps undone.
export const bookingsGuideEnded = (bookings) =>
	bookings.steps?.[BOOKINGS_STEPS.at(-1).id] === 'done' ||
	BOOKINGS_STEPS.every(({ id }) => bookingsStepDone(bookings, id));

const finish = () => {
	const bookings = useBookingsGuideStore.getState();
	if (bookings.finishedAt) return;
	track('guide-step', {
		guide: 'bookings',
		step: 'finished',
		status: 'done',
		skipped: String(
			BOOKINGS_STEPS.some(({ id }) => !bookingsStepDone(bookings, id)),
		),
	});
	useBookingsGuideStore.setState({ finishedAt: Date.now() });
};

// The user fills details in on simplybook.me, in another tab.
const useDetailsWatch = (available) => {
	useEffect(() => {
		if (!available) return;
		refreshBookings().catch(() => {});
		const back = () => {
			if (document.visibilityState === 'hidden') return;
			if (useBookingsGuideStore.getState().has?.details) return;
			refreshBookings().catch(() => {});
		};
		document.addEventListener('visibilitychange', back);
		return () => document.removeEventListener('visibilitychange', back);
	}, [available]);
};

export const BookingsGuide = ({ chat }) => {
	const id = useId();
	const bookings = useBookingsGuideStore();
	useDetailsWatch(bookings.available);
	const isDone = ({ id: step }) => bookingsStepDone(bookings, step);
	const done = BOOKINGS_STEPS.filter(isDone).length;
	const openId =
		bookings.step === undefined
			? BOOKINGS_STEPS.find((step) => !isDone(step))?.id
			: bookings.step;
	const events = useGuideEvents('bookings', {
		shown: BOOKINGS_STEPS,
		isDone,
		openId,
		hidden: !bookings.available,
	});

	if (!bookings.available) {
		return (
			<p className={`m-0 ${CAPTION}`}>
				{
					// translators: Shown in the AI Agent's chat in place of its bookings setup guide once the SimplyBook plugin is turned off or its account disconnected.
					__(
						'Bookings setup needs a connected SimplyBook account.',
						'extendify-local',
					)
				}
			</p>
		);
	}

	return (
		<section
			data-agentx-guide
			aria-labelledby={`${id}-title`}
			className="flex flex-col text-agentx-body text-agentx-guide-ink"
		>
			<div className="flex flex-col gap-1.5 pb-4">
				<h2 className="m-0 flex items-center gap-2 text-agentx-guide-title font-agentx-guide-title">
					<CalendarCheckIcon className="size-5 shrink-0 text-agentx-welcome" />
					<span>
						{
							// translators: Heading in the AI Agent's chat over its SimplyBook bookings setup guide.
							__('Set up bookings', 'extendify-local')
						}
					</span>
				</h2>
				<p className="m-0">
					{
						// translators: Shown in the AI Agent's chat under the heading of its SimplyBook bookings setup guide.
						__(
							'A few steps get your booking calendar ready. Skip any you don’t need.',
							'extendify-local',
						)
					}
				</p>
			</div>
			<div className="flex items-center gap-2 pb-3">
				<Ring done={done} total={BOOKINGS_STEPS.length} />
				<p id={`${id}-title`} className="m-0 flex-1 font-semibold">
					{
						// translators: Heading of the AI Agent's SimplyBook bookings setup guide, a list of steps to get online booking ready.
						__('Complete bookings setup', 'extendify-local')
					}
				</p>
				<span className={`shrink-0 tabular-nums ${CAPTION}`}>
					{progressOf(done, BOOKINGS_STEPS.length)}
				</span>
			</div>
			<ol className="m-0 flex list-none flex-col gap-1 p-0">
				{BOOKINGS_STEPS.map((step, at) => (
					<Step
						key={step.id}
						step={step}
						done={isDone(step)}
						open={step.id === openId}
						last={at === BOOKINGS_STEPS.length - 1}
						chat={chat}
						scrolls={bookings.step !== undefined}
						onToggle={() => {
							events.opened(step);
							useBookingsGuideStore.setState({
								step: step.id === openId ? null : step.id,
							});
						}}
						onDone={async () => {
							await markBookingsDone(step.id);
							const left = BOOKINGS_STEPS.slice(at + 1).find(
								(next) => !isDone(next),
							)?.id;
							useBookingsGuideStore.setState({ step: left ?? null });
							if (bookingsGuideEnded(useBookingsGuideStore.getState())) {
								events.finished(step);
								finish();
							}
						}}
					/>
				))}
			</ol>
		</section>
	);
};
