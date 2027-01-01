import { AI_HOST } from '@constants';
import { create } from 'zustand';

// Empty when the list couldn't be had, so this page load doesn't ask again.
export const useWeglotLanguagesStore = create(() => ({ languages: null }));

let asking = null;
export const weglotLanguages = () => {
	const { languages } = useWeglotLanguagesStore.getState();
	if (languages) return Promise.resolve(languages);
	asking ??= fetch(`${AI_HOST}/api/plugins/weglot/languages`, {
		signal: AbortSignal.timeout(15000),
	})
		.then((response) => (response.ok ? response.json() : {}))
		.then(({ languages }) =>
			Array.isArray(languages)
				? languages.flatMap(({ code, localName } = {}) =>
						typeof code === 'string'
							? [{ code, localName: localName || code }]
							: [],
					)
				: [],
		)
		.catch(() => [])
		.then((listed) => {
			useWeglotLanguagesStore.setState({ languages: listed });
			return listed;
		})
		.finally(() => {
			asking = null;
		});
	return asking;
};
