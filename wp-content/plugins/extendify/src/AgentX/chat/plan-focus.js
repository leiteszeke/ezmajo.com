import {
	centerBlock,
	centerGap,
	markBlock,
	siteFrame,
	unhighlight,
} from '@agentx/lib/block-box';
import { blockById } from '@agentx/lib/pick-block';
import { useEffect } from '@wordpress/element';

const EVERY_MS = 200;
// Late images and fonts move a centred block, so it is centred again until it holds.
const SETTLE_MS = 3000;
const OFF_PX = 24;
const TOUCHES = ['wheel', 'touchmove', 'keydown', 'mousedown'];

// A block's id is its place, so after a swap it named the other block; its section stays put.
const sectionOf = (doc, part) =>
	blockById(doc, part.split('.')[0]) ?? blockById(doc, part);

// Each edit reloads the page through a new frame, so every frame showing it keeps the section sharp.
// A reload keeps its scroll, which can leave an added block out of view.
export const usePlanFocus = (target, turn) => {
	useEffect(() => {
		if (!target) return;
		const covered = new Map();
		const touched = new Set();
		const stop = (event) => touched.add(event.currentTarget);
		const focus = () => {
			const frames =
				siteFrame()?.parentElement?.querySelectorAll('iframe') ?? [];
			for (const frame of frames) {
				const doc = frame.contentDocument;
				if (!doc?.defaultView || doc.readyState !== 'complete') continue;
				const section = sectionOf(doc, target);
				if (!section) continue;
				const block = blockById(doc, target) ?? section;
				const held = covered.get(doc);
				if (held?.section !== section) {
					markBlock(section);
					centerBlock(block);
					covered.set(doc, { section, at: Date.now(), y: null });
					for (const type of TOUCHES) {
						doc.addEventListener(type, stop, { passive: true });
					}
					continue;
				}
				if (touched.has(doc) || Date.now() - held.at > SETTLE_MS) continue;
				const { scrollY } = doc.defaultView;
				// A page still moving is a smooth scroll on its way there.
				if (scrollY === held.y && centerGap(block) > OFF_PX) centerBlock(block);
				held.y = scrollY;
			}
		};
		focus();
		const timer = setInterval(focus, EVERY_MS);
		return () => {
			clearInterval(timer);
			for (const doc of covered.keys()) {
				unhighlight(doc);
				for (const type of TOUCHES) doc.removeEventListener(type, stop);
			}
		};
	}, [target, turn]);
};
