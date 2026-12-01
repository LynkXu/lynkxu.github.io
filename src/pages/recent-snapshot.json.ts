import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getCollection } from 'astro:content';
import { getHomeRecentSnapshot } from '../lib/recent-activity';
import { filterDrafts } from '../utils/drafts';

export const GET: APIRoute = async () => {
	const posts = filterDrafts(await getCollection('blog')).filter((post) => !post.id.startsWith('en/'));
	const snapshot = await getHomeRecentSnapshot(posts);

	const photoThumbs: string[] = [];
	if (snapshot.photo?.recentPhotos?.length) {
		for (const img of snapshot.photo.recentPhotos) {
			if (img.isHeic) {
				photoThumbs.push(img.src);
			} else {
				const optimized = await getImage({
					src: img,
					width: 360,
					format: 'webp',
					quality: 80,
				});
				photoThumbs.push(optimized.src);
			}
		}
	}

	const payload = {
		updatedAt: snapshot.latest?.dateLabel || '',
		latest: snapshot.latest,
		memo: snapshot.memo,
		sport: snapshot.sport,
		media: snapshot.media,
		watch: snapshot.watch,
		book: snapshot.book,
		travel: snapshot.travel,
		photo: snapshot.photo
			? {
					thumbs: photoThumbs,
					sameDayCount: snapshot.photo.sameDayCount,
					totalCount: snapshot.photo.totalCount,
					model: snapshot.photo.model,
					sortTime: snapshot.photo.sortTime,
					dateLabel: snapshot.photo.dateLabel,
					shortDate: snapshot.photo.shortDate,
					dateTime: snapshot.photo.dateTime,
					href: snapshot.photo.href,
				}
			: null,
	};

	return new Response(JSON.stringify(payload), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'public, max-age=3600',
		},
	});
};
