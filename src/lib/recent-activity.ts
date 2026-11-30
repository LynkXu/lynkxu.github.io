import type { CollectionEntry } from 'astro:content';
import neodbData from '../data/neodb.json';
import sportsStats from '../data/sports-stats.json';
import stravaActivities from '../data/strava/activities.min.json';
import { travelPlaces } from '../data/travel-places';
import { getAllGossips } from '../utils/gossips';
import { getMediaStatusLabel, getPreferredTitle, toFilledStars } from './media-filter';
import { getPhotographyImages, type PhotographyImage } from './photography';
import { groupTravelArticlesByPlace } from './travel-articles';
import {
	buildMediaSnapshot,
	buildMemoSnapshot,
	buildPhotoSnapshot,
	buildSportSnapshot,
	buildTravelSnapshot,
	pickLatestStamp,
} from './recent-activity-format.mjs';

export interface LatestStamp {
	kind: 'memo' | 'sport' | 'media' | 'travel' | 'photo';
	label: string;
	text: string;
	shortDate: string;
	dateLabel: string;
	dateTime: string;
	href: string;
	sortTime: number;
}

export interface MemoSnapshot {
	text: string;
	stampText: string;
	imageUrl: string;
	imageCount: number;
	sortTime: number;
	dateLabel: string;
	shortDate: string;
	dateTime: string;
	href: string;
}

export interface SportSnapshot {
	name: string;
	sportLabel: string;
	heroValue: string;
	heroUnit: string;
	compactMetric: string;
	detailMetric: string;
	yearlySummary: string;
	stampText: string;
	sortTime: number;
	dateLabel: string;
	shortDate: string;
	dateTime: string;
	href: string;
}

export interface MediaSnapshot {
	title: string;
	statusLabel: string;
	kindLabel: string;
	starsCount: number;
	starsText: string;
	coverUrl: string;
	stampText: string;
	sortTime: number;
	dateLabel: string;
	shortDate: string;
	dateTime: string;
	href: string;
}

export interface TravelSnapshot {
	placesLabel: string;
	cityCount: number;
	totalCities: number;
	coordsLabel: string;
	articleTitle: string;
	stampText: string;
	sortTime: number;
	dateLabel: string;
	shortDate: string;
	dateTime: string;
	href: string;
}

export interface PhotoSnapshot {
	latest: PhotographyImage;
	recentPhotos: PhotographyImage[];
	sameDayCount: number;
	totalCount: number;
	model: string;
	stampText: string;
	sortTime: number;
	dateLabel: string;
	shortDate: string;
	dateTime: string;
	href: string;
}

export interface HomeRecentSnapshot {
	latest: LatestStamp | null;
	memo: MemoSnapshot | null;
	sport: SportSnapshot | null;
	media: MediaSnapshot | null;
	watch: MediaSnapshot | null;
	book: MediaSnapshot | null;
	travel: TravelSnapshot | null;
	photo: PhotoSnapshot | null;
}

type MediaKind = 'book' | 'movie' | 'tv' | 'game';

const MEDIA_KIND_LABELS: Record<MediaKind, string> = {
	book: '书籍',
	movie: '电影',
	tv: '剧集',
	game: '游戏',
};

interface NeoDBEntry {
	uuid?: string;
	created_time: string;
	shelf_type?: string;
	rating_grade?: number | null;
	item: {
		title: string;
		display_title?: string;
		cover_image_url?: string | null;
		localized_title?: Array<{ lang?: string; text?: string }>;
	};
}

function getNormalizedMediaRecords(kinds: MediaKind[]) {
	return kinds.flatMap((kind) =>
		((neodbData[kind] || []) as NeoDBEntry[]).map((entry) => ({
			id: entry.uuid || `${kind}-${entry.created_time}`,
			kindLabel: MEDIA_KIND_LABELS[kind],
			statusLabel: getMediaStatusLabel(kind, entry.shelf_type),
			title: getPreferredTitle(
				entry.item.localized_title,
				entry.item.title,
				entry.item.display_title,
			),
			stars: toFilledStars(entry.rating_grade),
			coverUrl: entry.item.cover_image_url || '',
			createdTime: entry.created_time,
		})),
	);
}

export async function getHomeRecentSnapshot(
	blogPosts: CollectionEntry<'blog'>[],
): Promise<HomeRecentSnapshot> {
	const [gossips, photos] = await Promise.all([
		getAllGossips(),
		getPhotographyImages(),
	]);

	const articlesByPlace = groupTravelArticlesByPlace(blogPosts);
	const allMedia = getNormalizedMediaRecords(['book', 'movie', 'tv', 'game']);
	const watchMedia = getNormalizedMediaRecords(['movie', 'tv']);
	const bookMedia = getNormalizedMediaRecords(['book']);

	const rawSport = buildSportSnapshot(stravaActivities) as Omit<SportSnapshot, 'yearlySummary'> | null;
	let yearlySummary = '';
	const runningYears = (sportsStats as { running?: { years?: Record<string, { distance?: string; count?: number }> } })?.running?.years;
	if (runningYears) {
		const latestYearKey = Object.keys(runningYears).sort((a, b) => Number(b) - Number(a))[0];
		const yearEntry = latestYearKey ? runningYears[latestYearKey] : null;
		if (yearEntry?.distance) {
			const dist = Number(yearEntry.distance);
			const distText = Number.isFinite(dist) ? dist.toFixed(1) : yearEntry.distance;
			yearlySummary = `${latestYearKey} 累计跑步 ${distText} km`;
		}
	}

	const snapshot = {
		memo: buildMemoSnapshot(gossips) as MemoSnapshot | null,
		sport: rawSport ? ({ ...rawSport, yearlySummary } as SportSnapshot) : null,
		media: buildMediaSnapshot(allMedia) as MediaSnapshot | null,
		watch: buildMediaSnapshot(watchMedia) as MediaSnapshot | null,
		book: buildMediaSnapshot(bookMedia) as MediaSnapshot | null,
		travel: buildTravelSnapshot(travelPlaces, articlesByPlace) as TravelSnapshot | null,
		photo: buildPhotoSnapshot(photos) as PhotoSnapshot | null,
	};

	return {
		...snapshot,
		latest: pickLatestStamp(snapshot) as LatestStamp | null,
	};
}
