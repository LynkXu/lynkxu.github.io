import type { TravelPlace } from '../data/travel-places.ts';
import { getPlaceMonth } from './travel-map-state.ts';

export type TripArticleSummary = {
	id: string;
	title: string;
	href: string;
	date: string;
	isoDate: string;
};

export type TravelTrip = {
	id: string;
	year: string;
	month: string;
	date: string;
	country: string;
	isOverseas: boolean;
	title: string;
	regionLabel: string;
	places: TravelPlace[];
	placeIds: string[];
	articles: TripArticleSummary[];
};

const getDateSortKey = (date: string) => {
	const match = date.match(/\d{4}([-.]\d{2})?/);
	return match ? match[0].replace('.', '-') : '';
};

const normalizeRegionPart = (location?: string) => {
	if (!location) return '';
	return location.replace(/,\s*中国$/, '').trim();
};

export function formatTripRegion(places: TravelPlace[]): string {
	const parts: string[] = [];
	for (const place of places) {
		const part = normalizeRegionPart(place.location);
		if (part && !parts.includes(part)) {
			parts.push(part);
		}
	}
	return parts.join(' · ');
}

export function groupPlacesIntoTrips(
	places: TravelPlace[],
	articlesByPlace: Record<string, TripArticleSummary[]> = {},
): TravelTrip[] {
	const visited = places
		.filter((place) => !place.status)
		.sort((a, b) => getDateSortKey(b.date).localeCompare(getDateSortKey(a.date)));

	const trips: TravelTrip[] = [];
	const groupIndex = new Map<string, TravelTrip>();

	for (const place of visited) {
		const dateKey = getDateSortKey(place.date) || place.date;
		const country = place.country || 'OTHER';
		const key = `${dateKey}::${country}`;
		let trip = groupIndex.get(key);

		if (!trip) {
			const year = place.date.match(/\d{4}/)?.[0] || '其他';
			trip = {
				id: `${dateKey}-${country.toLowerCase()}`,
				year,
				month: getPlaceMonth(place.date, year),
				date: dateKey,
				country,
				isOverseas: country !== 'CN',
				title: '',
				regionLabel: '',
				places: [],
				placeIds: [],
				articles: [],
			};
			groupIndex.set(key, trip);
			trips.push(trip);
		}

		trip.places.push(place);
		trip.placeIds.push(place.id);

		for (const article of articlesByPlace[place.id] ?? []) {
			if (!trip.articles.some((existing) => existing.id === article.id)) {
				trip.articles.push(article);
			}
		}
	}

	for (const trip of trips) {
		trip.title = trip.places.map((place) => place.name).join('、');
		trip.regionLabel = formatTripRegion(trip.places);
	}

	return trips;
}

export function getTravelSummary(places: TravelPlace[]) {
	const visited = places.filter((place) => !place.status);
	const countries = new Set(visited.map((place) => place.country).filter(Boolean));
	const living = places.find((place) => place.status === 'living') ?? null;
	const hometown = places.find((place) => place.status === 'hometown') ?? null;

	return {
		visitedCityCount: visited.length,
		countryCount: countries.size,
		living,
		hometown,
	};
}
