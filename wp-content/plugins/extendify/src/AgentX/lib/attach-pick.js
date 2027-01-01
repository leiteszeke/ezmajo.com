import { countPick } from '@agentx/lib/image-sources';
import { attachmentFor } from '@agentx/lib/site-images';

export const attachPick = async (which, chosen, { disclose = false } = {}) => {
	const image = await attachmentFor(which, chosen.image, { disclose });
	countPick({ ...chosen, disclose });
	return image;
};
