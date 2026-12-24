export const TWIKOO_ENV =
	'https://moonlit-mousse-b8e262.netlify.app/.netlify/functions/twikoo';

const CACHE_TTL_MS = 60_000;
const cachedCounts = new Map<string, { count: number; expiresAt: number }>();
const inflightRequests = new Map<string, Promise<Map<string, number>>>();

/**
 * Twikoo 的 COMMENT_GET 会同时匹配无尾斜杠和有尾斜杠的路径（如 /message 与 /message/），
 * 而 GET_COMMENTS_COUNT 对每个 url 做精确匹配；对非文件后缀路径一并查询两种写法再求和，
 * 以保证未展开时的统计与展开后列表顶部的一级评论数一致。
 */
export function getTwikooCountUrls(url: string): string[] {
	if (!url || url === '/' || /\.[^/]+$/.test(url)) return [url].filter(Boolean);
	return url.endsWith('/') ? [url, url.slice(0, -1)] : [url, `${url}/`];
}

/**
 * 构建期 / 服务端批量拉取 Twikoo 评论数，单次请求覆盖全站文章路径。
 * 网络不可用或超时时静默返回空 Map，不阻塞构建。
 */
export async function fetchTwikooCommentCounts(urls: string[]): Promise<Map<string, number>> {
	const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
	if (uniqueUrls.length === 0) return new Map();

	const now = Date.now();
	const result = new Map<string, number>();
	const missingUrls: string[] = [];

	for (const url of uniqueUrls) {
		const cached = cachedCounts.get(url);
		if (cached && now < cached.expiresAt) {
			result.set(url, cached.count);
		} else {
			missingUrls.push(url);
		}
	}

	if (missingUrls.length === 0) {
		return result;
	}

	const requestKey = [...missingUrls].sort().join('\0');
	let request = inflightRequests.get(requestKey);

	if (!request) {
		const queryUrls = Array.from(new Set(missingUrls.flatMap(getTwikooCountUrls)));
		request = (async () => {
			const controller = new AbortController();
			const timeout = setTimeout(() => controller.abort(), 4000);
			try {
				const res = await fetch(TWIKOO_ENV, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						event: 'GET_COMMENTS_COUNT',
						urls: queryUrls,
						// 仅统计一级评论，与 Twikoo 展开列表顶部 .tk-comments-count 口径一致
						includeReply: false,
						envId: TWIKOO_ENV,
					}),
					signal: controller.signal,
				});
				if (!res.ok) return new Map<string, number>();

				const json = await res.json();
				const rawCounts = new Map<string, number>();
				if (Array.isArray(json?.data)) {
					for (const item of json.data) {
						if (typeof item?.url === 'string' && typeof item?.count === 'number') {
							rawCounts.set(item.url, item.count);
						}
					}
				}

				const fetched = new Map<string, number>();
				const expiresAt = Date.now() + CACHE_TTL_MS;
				for (const url of missingUrls) {
					const variants = getTwikooCountUrls(url);
					const matchedCounts = variants
						.map((variant) => rawCounts.get(variant))
						.filter((count): count is number => typeof count === 'number');
					if (matchedCounts.length > 0) {
						const total = matchedCounts.reduce((sum, count) => sum + count, 0);
						fetched.set(url, total);
						cachedCounts.set(url, { count: total, expiresAt });
					}
				}
				return fetched;
			} catch {
				return new Map<string, number>();
			} finally {
				clearTimeout(timeout);
				inflightRequests.delete(requestKey);
			}
		})();
		inflightRequests.set(requestKey, request);
	}

	const fetched = await request;
	for (const [url, count] of fetched) {
		result.set(url, count);
	}
	return result;
}
