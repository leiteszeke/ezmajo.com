// A block comment makes pasteHandler skip its filter and keep raw HTML blocks.
// One pass can join what is left around an inner comment into a new one, so repeat.
export const withoutComments = (text) => {
	const stripped = text.replace(/<!--[\s\S]*?(-->|$)/g, '');
	return stripped === text ? text : withoutComments(stripped);
};
