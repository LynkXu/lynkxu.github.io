import { type CollectionEntry, getCollection } from 'astro:content';
import { filterDrafts } from '../utils/drafts';

export type BlogEntry = CollectionEntry<'blog'>;

export function isPrimaryLocalePost(post: Pick<BlogEntry, 'id'>): boolean {
	return !post.id.startsWith('en/');
}

export function getBlogPostSlug(post: Pick<BlogEntry, 'id' | 'data'>): string {
	return post.data.slug ?? post.id;
}

export function getBlogPostHref(post: Pick<BlogEntry, 'id' | 'data'>): string {
	return `/blog/${getBlogPostSlug(post)}.html`;
}

export async function getPublishedBlogPosts(): Promise<BlogEntry[]> {
	return filterDrafts(await getCollection('blog'))
		.filter(isPrimaryLocalePost)
		.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
