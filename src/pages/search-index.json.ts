import type { APIRoute } from 'astro';
import { getBlogPostSlug, getPublishedBlogPosts } from '../lib/blog';
import { toArticleExcerpt } from '../utils/plain-text';

export const GET: APIRoute = async () => {
	const posts = await getPublishedBlogPosts();

	const searchData = posts.map((post) => ({
		id: post.id,
		slug: getBlogPostSlug(post),
		title: post.data.title,
		description: post.data.description || toArticleExcerpt(post.body, 110),
		pubDate: post.data.pubDate.toISOString(),
		tags: post.data.tags || [],
		categories: post.data.categories || [],
		draft: Boolean(post.data.draft),
	}));

	return new Response(JSON.stringify(searchData), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'public, max-age=3600',
		},
	});
};
