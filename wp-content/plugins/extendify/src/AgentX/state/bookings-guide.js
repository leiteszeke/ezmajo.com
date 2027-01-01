import { create } from 'zustand';

// Null without a connected SimplyBook account, so nothing offers the guide.
export const useBookingsGuideStore = create(() => ({
	...(window.extAgentXData?.bookingsGuide ?? { steps: {}, has: {} }),
	available: Boolean(window.extAgentXData?.bookingsGuide),
	// Unset until the user opens or closes one, so the guide opens its next step.
	step: undefined,
	// Asked for in the chat; it goes in once the run that asked ends.
	opening: false,
}));
