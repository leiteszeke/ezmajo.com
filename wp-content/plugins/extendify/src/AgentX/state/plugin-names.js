import { create } from 'zustand';

// wordpress.org's record for each slug, or missing, so a card can't name one plugin and install another.
export const usePluginNamesStore = create(() => ({ found: {} }));
