import { useStatusStore } from '@agentx/state/status';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

export const reading = () =>
	// translators: Shown in the AI Agent's chat while it starts working on the user's message. Keep the meaning and tone rather than translating word for word.
	__('Reading your message', 'extendify-local');

// Between two steps the line already up stays, rather than a line of its own.
export const useHeld = (line) => {
	const held = useStatusStore((state) => state.held);
	useEffect(() => {
		if (line) useStatusStore.getState().hold(line);
	}, [line]);
	return line || held || reading();
};

// Seeded by the turn, so a line keeps its wording until the next message.
export const oneFor = (seed = '', lines) => {
	let hash = 0;
	for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return lines[hash % lines.length];
};

// A running step's label is a span, since a status region inside the steps' toggle drops out of its name.
export const StatusLine = ({
	text,
	as: Tag = 'output',
	className = 'block text-agentx-body',
}) => {
	const status = useStatusStore((state) => state.text);
	const held = useStatusStore((state) => state.held);

	return (
		<Tag
			className={`w-fit animate-agentx-shimmer bg-[linear-gradient(90deg,var(--color-agentx-status)_40%,var(--color-agentx-shimmer)_50%,var(--color-agentx-status)_60%)] bg-size-[200%_100%] bg-clip-text text-transparent motion-reduce:animate-none ${className}`}
		>
			{text ?? status ?? held ?? reading()}
		</Tag>
	);
};
