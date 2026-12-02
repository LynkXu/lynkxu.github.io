import rss from '@astrojs/rss';
import { marked } from 'marked';
import { SITE_AUTHOR, SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { getBlogPostHref, getPublishedBlogPosts } from '../lib/blog';
import { toArticleExcerpt } from '../utils/plain-text';

function renderRssHtml(rawBody, siteOrigin) {
	const preprocessed = String(rawBody || '')
		.replace(/^import\s+.*$/gm, '')
		.replace(
			/^::link-card\{url="([^"]+)"(?:\s*,\s*style="[^"]+")?\}$/gm,
			(_, url) => `<p><a href="${url}">${url}</a></p>`,
		);

	const rendered = String(marked.parse(preprocessed, { gfm: true, breaks: false }));
	if (!siteOrigin) return rendered;

	const origin = String(siteOrigin).replace(/\/+$/, '');
	return rendered.replace(
		/\b(href|src)=(["'])(\/(?!\/)[^"']*)\2/gi,
		(_, attr, quote, relPath) => `${attr}=${quote}${origin}${relPath}${quote}`,
	);
}

export async function GET(context) {
	const posts = await getPublishedBlogPosts();
	const siteOrigin = context.site ? new URL(context.site).origin : 'https://lynkxu.com';

	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site,
		items: posts.map((post) => ({
			title: post.data.title,
			author: SITE_AUTHOR,
			link: getBlogPostHref(post),
			pubDate: post.data.pubDate,
			description: post.data.description || toArticleExcerpt(post.body, 110),
			content: renderRssHtml(post.body, siteOrigin),
		})),
	});
}
