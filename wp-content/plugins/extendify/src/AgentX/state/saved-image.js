import { create } from 'zustand';

// Written where images are saved, which can't import the chat that adds their cards.
// failed: the last upload's error, which a skipped card reports so the agent never guesses at it.
export const useSavedImageStore = create(() => ({ image: null, failed: null }));

export const reportImage = (image) => {
	if (image?.id) useSavedImageStore.setState({ image });
};
