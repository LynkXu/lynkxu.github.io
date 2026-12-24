export const TWIKOO_ENV =
	'https://moonlit-mousse-b8e262.netlify.app/.netlify/functions/twikoo';

const CACHE_TTL_MS = 60_000;
let cachedCounts: { expiresAt: number; map: Map<string, number> } | null = null;
let inflightRequest: Promise<Map<string, number>> | null = null;

/**
 * 构建期 / 服务端批量拉取 Twikoo 评论数，单次请求覆盖全站文章路径。
 * 网络不可用或超时时静默返回空 Map，不阻塞构建。
 */
export async function fetchTwikooCommentCounts(urls: string[]): Promise<Map<string, number>> {
	const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
	if (uniqueUrls.length === 0) return new Map();

	const now = Date.now();
	if (cachedCounts && now < cachedCounts.expiresAt) {
		const hasAll = uniqueUrls.every((url) => cachedCounts!.map.has(url));
		if (hasAll) return cachedCounts.map;
	}

	if (inflightRequest) {
		return inflightRequest;
	}

	inflightRequest = (async () => {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 4000);
		try {
			const res = await fetch(TWIKOO_ENV, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					event: 'GET_COMMENTS_COUNT',
					urls: uniqueUrls,
					// 仅统计一级评论，与 Twikoo 展开列表顶部 .tk-comments-count 口径一致
					includeReply: false,
					envId: TWIKOO_ENV,
				}),
				signal: controller.signal,
			});
			if (!res.ok) return new Map<string, number>();

			const json = await res.json();
			const map = new Map<string, number>();
			if (Array.isArray(json?.data)) {
				for (const item of json.data) {
					if (typeof item?.url === 'string' && typeof item?.count === 'number') {
						map.set(item.url, item.count);
					}
				}
			}
			cachedCounts = { expiresAt: Date.now() + CACHE_TTL_MS, map };
			return map;
		} catch {
			return new Map<string, number>();
		} finally {
			clearTimeout(timeout);
			inflightRequest = null;
		}
	})();

	return inflightRequest;
}
