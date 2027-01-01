import { createPortal, useRef, useState } from '@wordpress/element';

// A three-digit hex needs a letter, so a number like "#123" stays plain.
const HEX =
	/((?<![\w&])#(?:[\da-f]{6}|(?=[\da-f]{0,2}[a-f])[\da-f]{3})(?![\w-]))/i;

const swatched = (node) => {
	if (!node.children || node.tagName === 'pre') return;
	// A rehype plugin changes the tree it's given.
	node.children = node.children.flatMap((child) => {
		if (child.type !== 'text') {
			swatched(child);
			return [child];
		}
		return child.value.split(HEX).flatMap((piece, at) => {
			if (at % 2) {
				return [
					{
						type: 'element',
						tagName: 'span',
						properties: { dataHex: piece },
						children: [{ type: 'text', value: piece }],
					},
				];
			}
			return piece ? [{ type: 'text', value: piece }] : [];
		});
	});
};

// Each hex color in the agent's words becomes a span the chat draws with its swatch.
export const rehypeSwatches = () => swatched;

const SIZE = 80;
const GAP = 8;
const EDGE = 8;
// Light inside, dark outside, so the color stands apart from any background behind it.
const RINGS =
	'0 0 0 2px rgba(255, 255, 255, 0.95), 0 0 0 3px rgba(17, 17, 17, 0.8)';

// Phones have no hover, so the small square beside the hex is the one that always shows.
export const Swatched = ({ hex }) => {
	const anchor = useRef(null);
	const [at, setAt] = useState(null);

	const show = () => {
		const rect = anchor.current?.getBoundingClientRect();
		const view = anchor.current?.ownerDocument.defaultView;
		if (!rect || !view) return;
		const above = rect.top - GAP - SIZE >= EDGE;
		setAt({
			top: above ? rect.top - GAP - SIZE : rect.bottom + GAP,
			left: Math.min(
				Math.max(rect.left + rect.width / 2 - SIZE / 2, EDGE),
				view.innerWidth - SIZE - EDGE,
			),
		});
	};
	const hide = () => setAt(null);

	return (
		<span
			ref={anchor}
			className="inline-flex items-center gap-1 whitespace-nowrap align-[-0.125em]"
			onPointerEnter={(event) => event.pointerType !== 'touch' && show()}
			onPointerLeave={hide}
			onPointerDown={hide}
		>
			<span
				aria-hidden="true"
				className="inline-block size-3 shrink-0 rounded-[3px] border border-solid border-agentx-card-border"
				style={{ backgroundColor: hex }}
			/>
			<span>{hex}</span>
			{at &&
				createPortal(
					<span
						role="tooltip"
						aria-hidden="true"
						className="pointer-events-none fixed z-100001 block size-20 animate-agentx-tooltip rounded-agentx-control motion-reduce:animate-none"
						style={{ ...at, backgroundColor: hex, boxShadow: RINGS }}
					/>,
					// Outside the shell none of the agent's styles apply.
					document.getElementById('extendify-agentx-shell') ??
						anchor.current.closest('.extendify-agentx') ??
						document.body,
				)}
		</span>
	);
};

export const WithSwatches = ({ text }) =>
	String(text)
		.split(HEX)
		.map((piece, at) => (at % 2 ? <Swatched key={at} hex={piece} /> : piece));
