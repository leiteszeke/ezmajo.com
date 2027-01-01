import { SHEET_CLOSE } from '@agentx/chat/styles';
import { sheetKeys } from '@agentx/lib/keyboard';
import { Tooltip } from '@agentx/Tooltip';
import { useId } from '@wordpress/element';
import { closeSmall, Icon } from '@wordpress/icons';
import { motion, useDragControls, useReducedMotion } from 'motion/react';

const SLIDE = { type: 'spring', stiffness: 400, damping: 40 };

export const Docked = ({
	sheet,
	title,
	closeLabel,
	onClose,
	onKeyDown,
	busy = false,
	drag = false,
	height = 0,
	children,
}) => {
	const id = useId();
	const reduceMotion = useReducedMotion();
	const controls = useDragControls();
	return (
		<>
			<div
				aria-hidden="true"
				data-outside
				onClick={onClose}
				className="absolute inset-0 z-20"
			/>
			{/* Ends at the chat box's top edge, so the panel slides up out of it. */}
			<div
				data-docked
				className="pointer-events-none absolute inset-x-0 top-0 -bottom-(--agentx-dock-gap) z-30 [clip-path:inset(-3rem_-3rem_0_-3rem)]"
			>
				<motion.div
					ref={sheet}
					role="dialog"
					aria-modal="true"
					aria-labelledby={`${id}-title`}
					// A click on its heading or empty space keeps focus, and with it Escape, in the panel.
					tabIndex={-1}
					onKeyDown={(event) => {
						onKeyDown?.(event);
						sheetKeys(event, sheet.current, onClose);
					}}
					initial={{ y: '100%' }}
					animate={{ y: 0 }}
					exit={{ y: '100%' }}
					transition={reduceMotion ? { duration: 0 } : SLIDE}
					{...(drag && {
						drag: busy ? false : 'y',
						dragControls: controls,
						dragListener: false,
						dragConstraints: { top: 0, bottom: 0 },
						dragElastic: { top: 0, bottom: 0.8 },
						onDragEnd: (_, { offset, velocity }) =>
							(offset.y > 80 || velocity.y > 500) && onClose(),
					})}
					style={height > 0 ? { height } : undefined}
					className={`pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col rounded-t-agentx-chat-box border-(length:--agentx-chat-box-border-width) border-b-0 border-agentx-docked-border bg-agentx-docked text-agentx-docked-ink outline-none ${height > 0 ? '' : 'max-h-[min(32rem,85%)]'}`}
				>
					{drag && (
						<div
							aria-hidden="true"
							data-handle
							onPointerDown={(event) => controls.start(event)}
							className="group flex shrink-0 cursor-grab touch-none justify-center pt-2 active:cursor-grabbing"
						>
							<span className="h-1 w-9 rounded-full bg-agentx-sheet-handle transition-colors group-hover:bg-agentx-sheet-handle-hover" />
						</div>
					)}
					<div className="flex shrink-0 items-center justify-between gap-2 ps-4 pe-2 pt-2 pb-1">
						<h2
							id={`${id}-title`}
							className="m-0 text-agentx-sheet-title font-agentx-sheet-title text-agentx-docked-ink"
						>
							{title}
						</h2>
						<Tooltip text={closeLabel}>
							<button
								type="button"
								onClick={onClose}
								disabled={busy}
								aria-label={closeLabel}
								className={SHEET_CLOSE}
							>
								<Icon icon={closeSmall} size={24} className="fill-current" />
							</button>
						</Tooltip>
					</div>
					{children}
				</motion.div>
			</div>
		</>
	);
};
