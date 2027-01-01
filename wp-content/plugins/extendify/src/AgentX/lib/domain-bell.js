import {
	cachedDomains,
	onTemporaryAddress,
	searchUrl,
} from '@agentx/lib/guide';
import { createDomainUrlLink } from '@assist/lib/domains';

export const bellDomain = () => {
	const [domain] = cachedDomains();
	const search = searchUrl();
	if (!domain || !search) return null;
	const { devbuild, siteTitle } = window.extSharedData ?? {};
	const type = devbuild || onTemporaryAddress() ? 'primary' : 'secondary';
	const flagged = window.extAgentXData?.domainBell?.[type];
	if (!devbuild && (!siteTitle || !flagged)) return null;
	return {
		id: `domain-${type}`,
		type,
		domain,
		url: createDomainUrlLink(search, domain),
	};
};
