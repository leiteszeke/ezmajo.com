import { Docked } from '@agentx/chat/Docked';
import { HISTORY_ACTION, HISTORY_FOLD } from '@agentx/chat/styles';
import {
	ago,
	changeLabel,
	decksOf,
	historyOf,
	opLabel,
	opOnPage,
	pagesOf,
	styledLabel,
} from '@agentx/lib/changes';
import { discard, draftUrl, restore } from '@agentx/lib/draft';
import { askLive, markUndid } from '@agentx/lib/draft-actions';
import { pageUrl } from '@agentx/lib/follow-site';
import { showCurrent, showDraft } from '@agentx/lib/show-draft';
import { coverWhile, switchSite } from '@agentx/lib/switch-site';
import { useDraftStore } from '@agentx/state/draft';
import { useRunStore } from '@agentx/state/run';
import { Tooltip } from '@agentx/Tooltip';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { cog, color, Icon, pencil, trash } from '@wordpress/icons';

const AT = 'extendify-draft-at';
const { variations = [] } = window.extAgentXData ?? {};

const siteFrame = () => document.getElementById('extendify-agentx-site');
const shownPage = () => pageUrl(siteFrame().contentWindow.location.href);

// The site as it stood right after a version, rendered without changing anything.
const atUrl = (version, id) => {
	const url = new URL(draftUrl(shownPage(), version));
	url.searchParams.set(AT, id);
	return url.href;
};

const OP_ICONS = { attributes: cog, remove: trash };
// A request's palette color or theme setting joins its block edits in one change.
const EDITS = ['block', 'palette', 'settings'];

const editsOf = (version) => {
	if (!EDITS.includes(version.kind)) return [];
	const onePage = pagesOf(version).length === 1;
	return [
		...version.changed.map((item, at) => ({
			key: `${item.block}:${at}`,
			icon: OP_ICONS[item.op] ?? pencil,
			text: onePage ? opLabel(item) : opOnPage(item),
		})),
		...(version.styled ?? []).map((item, at) => ({
			key: `styled:${at}`,
			icon: item.layer === 'settings' ? cog : color,
			text: styledLabel(item),
		})),
	];
};

const rail = ({ first, last }) =>
	[
		'before:absolute before:start-4 before:w-px before:bg-agentx-history-rail',
		first ? 'before:top-4.5' : 'before:top-0',
		last ? 'before:bottom-[calc(100%-1.125rem)]' : 'before:bottom-0',
		first && last ? 'before:hidden' : '',
	].join(' ');

const dotOf = ({ nested, current, viewing }) => {
	if (current) return 'size-2 bg-agentx-history-dot-current';
	const size = nested ? 'size-1' : 'size-1.5';
	return `${size} ${viewing ? 'bg-agentx-history-dot-previewing' : 'bg-agentx-history-dot'}`;
};

// Centered on the rail, and larger than the dot so its time is easy to hover.
const DOT_AT =
	'absolute top-2.5 start-[8.5px] size-4 items-center justify-center';

// Every change in the draft, saved or not, newest first, to look at again or go back to.
export const ChangesSheet = ({ changes, onClose }) => {
	const sheet = useRef(null);
	const live = useDraftStore();
	const working = useRunStore((state) => state.working);
	const stuck = live.clashes.length > 0;
	const draft = changes ?? live;
	const [previewingNow, setPreviewing] = useState(null);
	const [editsOpen, setEditsOpen] = useState([]);
	const [decksOpen, setDecksOpen] = useState([]);
	const [olderOpen, setOlderOpen] = useState(false);
	// A demo state names what it opens, since the panel stays mounted between states.
	const previewing = changes?.previewing ?? previewingNow;
	const openDecks = changes?.opened ?? decksOpen;
	const openEdits = changes?.edits ?? editsOpen;
	const [busy, setBusy] = useState(false);
	const [problem, setProblem] = useState(null);
	const { rows, savedId, refused, shown } = historyOf(draft);
	const savedIsCurrent = shown === savedId && !refused;

	useEffect(() => {
		// A demo state leaves focus on the dev tool, where the arrow keys step through the states.
		if (changes) return;
		sheet.current?.focus({ preventScroll: true });
	}, []);

	// A preview lasts only while the panel is open.
	const close = async () => {
		if (busy) return;
		onClose();
		if (previewing === null || changes) return;
		await showCurrent();
	};

	const preview = (versionId) => {
		if (busy || working || changes) return;
		const again = previewing === versionId;
		setPreviewing(again ? null : versionId);
		if (again) showCurrent();
		else switchSite(siteFrame(), atUrl(live.version, versionId));
	};

	const restoreTo = async (versionId) => {
		if (busy || stuck || working || changes) return;
		setBusy(true);
		setProblem(null);
		try {
			await coverWhile(() =>
				showDraft(
					() => (versionId === savedId ? discard() : restore(versionId)),
					{ pressed: true },
				),
			);
			markUndid();
			onClose();
			// A restore that left the draft as it was switches nothing, so the preview would stay.
			if (previewing !== null) await showCurrent();
		} catch (error) {
			if (error?.code === 'live_changed') {
				onClose();
				askLive(
					'restore',
					(live) => restore(versionId, live),
					error.data?.live ?? [],
				);
				return;
			}
			setProblem(
				// translators: Shown in the AI Agent's history of changes when going back to one of them failed.
				__("Couldn't go back to that. Please try again.", 'extendify-local'),
			);
			setBusy(false);
		}
	};

	const toggle = (set, versionId) =>
		set((open) =>
			open.includes(versionId)
				? open.filter((each) => each !== versionId)
				: [...open, versionId],
		);

	const holds = (versions) =>
		versions.some(({ id }) => id === shown || id === previewing);

	// A run folds behind its newest, unless the site shows or previews one of the others.
	const rowsOf = ([top, ...tried]) => {
		const open = openDecks.includes(top.id) || holds(tried);
		return [
			{ version: top, tried },
			...(open ? tried.map((version) => ({ version, nested: true })) : []),
		];
	};

	const savedAt = rows.findIndex(({ id }) => id === savedId);
	const newer = savedAt < 0 ? rows : rows.slice(0, savedAt);
	// A save refused for one source leaves changes older than it unsaved.
	const unsaved = (version) => refused && !version.saved;
	const stretches = [];
	for (const version of savedAt < 0 ? [] : rows.slice(savedAt)) {
		const last = stretches.at(-1);
		if (last && unsaved(last[0]) === unsaved(version)) last.push(version);
		else stretches.push([version]);
	}
	// A run across the save line would fold unsaved changes under saved ones.
	const decksOn = (side) =>
		stretches.filter(([first]) => unsaved(first) === side).flatMap(decksOf);
	const [lastSave, ...olderDecks] = savedAt < 0 ? [null] : decksOn(false);
	const forced = holds(olderDecks.flat());
	const showOlder = (changes?.older ?? olderOpen) || forced;
	const items = [
		...[...decksOf(newer), ...decksOn(true)].flatMap(rowsOf),
		{ live: true },
		...(lastSave ? rowsOf(lastSave) : [{ version: null }]),
		...(showOlder ? olderDecks.flatMap(rowsOf) : []),
		...(olderDecks.length && !forced ? [{ older: true }] : []),
	];

	const actions = (versionId, viewing) => (
		<span
			className={`flex items-center gap-1.5 whitespace-nowrap ${
				viewing
					? ''
					: '[@media(hover:hover)]:not-group-focus-within/row:not-group-hover/row:sr-only'
			}`}
		>
			<button
				type="button"
				aria-disabled={busy || working}
				onClick={() => preview(versionId)}
				className={HISTORY_ACTION}
			>
				{viewing
					? // translators: Stops showing one of the changes in the AI Agent's history of changes, and shows the site as it is now.
						__('End preview', 'extendify-local')
					: // translators: Shows the site as it was at one of the changes in the AI Agent's history of changes, until the history closes.
						__('Preview', 'extendify-local')}
			</button>
			<span aria-hidden="true" className="text-agentx-docked-muted">
				·
			</span>
			<button
				type="button"
				aria-disabled={busy || stuck || working}
				onClick={() => restoreTo(versionId)}
				className={HISTORY_ACTION}
			>
				{
					// translators: Goes back to one of the changes in the AI Agent's history of changes, as a new change.
					__('Restore', 'extendify-local')
				}
			</button>
		</span>
	);

	const statusOf = (version, current) => {
		if (current) {
			// translators: Marks the change the site shows now in the AI Agent's history of changes.
			return __('Current', 'extendify-local');
		}
		if (!version) return null;
		if (version.undone) {
			// translators: Marks a saved change that was undone, which the next Save takes off the live site, in the AI Agent's history of changes.
			return __('Undone', 'extendify-local');
		}
		if (version.kind === 'live') {
			// translators: Marks a change in the AI Agent's history that saved on the site at once, like a new logo, so there is nothing to discard.
			return __('Saved', 'extendify-local');
		}
		return null;
	};

	const row = ({ version, tried = [], nested }, ends) => {
		const versionId = version?.id ?? savedId;
		const current = version ? versionId === shown : savedIsCurrent;
		const viewing = previewing === versionId;
		const edits = version ? editsOf(version) : [];
		const editsShown = openEdits.includes(versionId);
		const deckOpen = tried.length > 0 && rowsOf([version, ...tried]).length > 1;
		const deckForced = holds(tried);
		const status = statusOf(version, current);
		const dot = (
			<span
				aria-hidden="true"
				data-dot
				className={`rounded-full ${dotOf({ nested, current, viewing })}`}
			/>
		);
		const label = version
			? changeLabel(version, draft.versions, variations)
			: // translators: The bottom of the AI Agent's history of changes before anything was saved: the site as it was last saved, live for visitors.
				__('Last saved', 'extendify-local');
		return (
			<div
				data-row
				className={`group/row relative flex items-start gap-2 rounded-agentx-control py-2 pe-2.5 transition-colors motion-reduce:transition-none ${rail(ends)} ${nested ? 'ps-11' : 'ps-8'} ${viewing ? 'bg-agentx-history-previewing' : 'hover:bg-agentx-history-hover'}`}
			>
				{version ? (
					<Tooltip text={ago(version.at)} className={DOT_AT}>
						{dot}
					</Tooltip>
				) : (
					<span className={`flex ${DOT_AT}`}>{dot}</span>
				)}
				<span className="flex min-w-0 flex-1 flex-col gap-1">
					<span className="flex min-w-0 items-baseline gap-1.5 text-agentx-body">
						<span title={label} className="min-w-0 truncate">
							{label}
						</span>
						{version && <span className="sr-only">{ago(version.at)}</span>}
						{edits.length > 0 && (
							<button
								type="button"
								aria-expanded={editsShown}
								aria-label={
									editsShown
										? // translators: Screen reader name for Hide, which folds the list of edits one change made in the AI Agent's history of changes.
											__('Hide edits', 'extendify-local')
										: undefined
								}
								onClick={() => toggle(setEditsOpen, versionId)}
								className={HISTORY_FOLD}
							>
								{editsShown
									? // translators: Folds a list that was opened in the AI Agent's history of changes. Keep it short.
										__('Hide', 'extendify-local')
									: sprintf(
											// translators: %d is how many edits, like a heading's text, one change made in the AI Agent's history of changes. Pressed, it lists them. Keep it short.
											_n(
												'%d edit',
												'%d edits',
												edits.length,
												'extendify-local',
											),
											edits.length,
										)}
							</button>
						)}
						{tried.length > 0 && !deckForced && (
							<Tooltip
								text={
									deckOpen
										? __('Hide earlier changes', 'extendify-local')
										: sprintf(
												// translators: %d is how many earlier changes to one thing, like other colors put on a button in a row, are folded under the newest in the AI Agent's history of changes. Tooltip on the +N that lists them.
												_n(
													'Show %d earlier change',
													'Show %d earlier changes',
													tried.length,
													'extendify-local',
												),
												tried.length,
											)
								}
							>
								<button
									type="button"
									aria-expanded={deckOpen}
									aria-label={
										deckOpen
											? // translators: Screen reader name for Hide, which folds the earlier changes to one thing, like other colors put on a button in a row, in the AI Agent's history of changes.
												__('Hide earlier changes', 'extendify-local')
											: sprintf(
													// translators: %d is how many earlier changes to one thing, like other colors put on a button in a row, sit under the newest in the AI Agent's history of changes. Screen reader name for the +N that lists them.
													_n(
														'+%d earlier change',
														'+%d earlier changes',
														tried.length,
														'extendify-local',
													),
													tried.length,
												)
									}
									onClick={() => toggle(setDecksOpen, version.id)}
									className={HISTORY_FOLD}
								>
									{deckOpen
										? __('Hide', 'extendify-local')
										: sprintf(
												// translators: %d is how many earlier changes to one thing, like other colors put on a button in a row, fold under the newest in the AI Agent's history of changes. Pressed, it lists them. Keep it short.
												__('+%d', 'extendify-local'),
												tried.length,
											)}
								</button>
							</Tooltip>
						)}
					</span>
					{editsShown && (
						<ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-agentx-caption text-agentx-docked-ink">
							{edits.map((line) => (
								<li key={line.key} className="flex items-start gap-1.5">
									<Icon
										icon={line.icon}
										size={16}
										className="shrink-0 fill-agentx-docked-muted"
									/>
									<span className="min-w-0 break-words">{line.text}</span>
								</li>
							))}
						</ul>
					)}
				</span>
				<span className="flex h-5 shrink-0 items-center gap-2.5 text-agentx-caption whitespace-nowrap">
					{status && (
						<span
							className={
								current ? 'text-agentx-docked-ink' : 'text-agentx-docked-muted'
							}
						>
							{status}
						</span>
					)}
					{!current && actions(versionId, viewing)}
				</span>
			</div>
		);
	};

	const liveLine = (ends) => (
		<div
			className={`relative flex items-center gap-2 pt-3 pe-2.5 pb-1 ps-8 text-agentx-caption text-agentx-docked-muted ${rail(ends)}`}
		>
			<span>
				{lastSave
					? sprintf(
							// translators: %s is how long ago the site was last saved, like 41 minutes ago. A line in the AI Agent's history of changes over the change visitors see now.
							__('Live on your site · saved %s', 'extendify-local'),
							ago(lastSave[0].at),
						)
					: // translators: A line in the AI Agent's history of changes over the site visitors see now, before anything was saved through the agent.
						__('Live on your site', 'extendify-local')}
			</span>
			<span aria-hidden="true" className="h-px flex-1 bg-agentx-history-line" />
		</div>
	);

	const endsAt = (at) => ({ first: at === 0, last: at === items.length - 1 });

	return (
		<Docked
			sheet={sheet}
			title={
				// translators: Heading of the AI Agent's history of changes, saved or not.
				__('History', 'extendify-local')
			}
			closeLabel={
				// translators: Closes the AI Agent's history of changes, and ends any preview from it.
				__('Close', 'extendify-local')
			}
			onClose={close}
		>
			<ol className="m-0 flex min-h-0 list-none flex-col overflow-y-auto px-1.5 pt-0 pb-2 text-agentx-docked-ink">
				{items.map((item, at) => {
					if (item.live) return null;
					if (item.older) {
						return (
							<li key="older" className={`relative ps-6 ${rail(endsAt(at))}`}>
								<button
									type="button"
									aria-expanded={showOlder}
									onClick={() => setOlderOpen((open) => !open)}
									className={`${HISTORY_FOLD} my-1.5 ms-2`}
								>
									{showOlder
										? // translators: Folds the older saved changes back in the AI Agent's history of changes.
											__('Hide older', 'extendify-local')
										: // translators: Lists the older saved changes in the AI Agent's history of changes, kept folded under the last save.
											__('Show older', 'extendify-local')}
								</button>
							</li>
						);
					}
					return (
						<li
							key={item.version?.id ?? 'saved'}
							data-nested={item.nested || undefined}
						>
							{items[at - 1]?.live && liveLine(endsAt(at - 1))}
							{row(item, endsAt(at))}
						</li>
					);
				})}
			</ol>
			{problem && (
				<p
					role="alert"
					className="m-0 px-4 pb-3 text-agentx-body text-agentx-alert"
				>
					{problem}
				</p>
			)}
		</Docked>
	);
};
