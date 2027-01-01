import { create } from 'zustand';

// The image card a typed "you pick one" asks to choose for, as its Choose for me would.
export const useChooseStore = create(() => ({ call: null }));

export const chooseOn = (call) => useChooseStore.setState({ call });
