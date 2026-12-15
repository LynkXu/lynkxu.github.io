import assert from 'node:assert/strict';
import test from 'node:test';

import type { TravelPlace } from '../src/data/travel-places.ts';
import { formatTripRegion, getTravelSummary, groupPlacesIntoTrips } from '../src/lib/travel-trips.ts';

const samplePlaces: TravelPlace[] = [
	{ id: 'cn-shanghai', name: '上海', lat: 31.23, lng: 121.47, date: '2020 - 至今', status: 'living', country: 'CN', location: '上海, 中国' },
	{ id: 'cn-luan', name: '六安', lat: 31.73, lng: 116.43, date: '1998', status: 'hometown', country: 'CN', location: '安徽, 中国' },
	{ id: 'my-kuala-lumpur', name: '吉隆坡', lat: 3.139, lng: 101.6869, date: '2026-12', country: 'MY', location: '马来西亚' },
	{ id: 'cn-chengdu', name: '成都', lat: 30.65, lng: 104.07, date: '2026-09', country: 'CN', location: '四川, 中国' },
	{ id: 'cn-chongqing', name: '重庆', lat: 29.59, lng: 106.55, date: '2026-09', country: 'CN', location: '重庆, 中国' },
	{ id: 'cn-hong-kong', name: '香港', lat: 22.28, lng: 114.17, date: '2025-05', country: 'CN', location: '香港, 中国' },
	{ id: 'cn-shenzhen', name: '深圳', lat: 22.54, lng: 114.05, date: '2025-05', country: 'CN', location: '广东, 中国' },
	{ id: 'kr-jeju', name: '济州岛', lat: 33.5, lng: 126.51, date: '2025-05', country: 'KR', location: '韩国' },
];

test('groups same-month same-country places into a single trip without merging different countries', () => {
	const sharedArticle = {
		id: '2026-09-16-travel-in-gap',
		title: '重庆 & 成都七日游',
		href: '/blog/2026-09-16-travel-in-gap.html',
		date: '2026.09.16',
		isoDate: '2026-09-16T00:00:00.000Z',
	};

	const trips = groupPlacesIntoTrips(samplePlaces, {
		'cn-chengdu': [sharedArticle],
		'cn-chongqing': [sharedArticle],
	});

	assert.equal(trips.length, 4);
	assert.deepEqual(
		trips.map((t) => ({ id: t.id, title: t.title, region: t.regionLabel, overseas: t.isOverseas })),
		[
			{ id: '2026-12-my', title: '吉隆坡', region: '马来西亚', overseas: true },
			{ id: '2026-09-cn', title: '成都、重庆', region: '四川 · 重庆', overseas: false },
			{ id: '2025-05-cn', title: '香港、深圳', region: '香港 · 广东', overseas: false },
			{ id: '2025-05-kr', title: '济州岛', region: '韩国', overseas: true },
		],
	);

	// Shared article across two cities in the same trip is deduplicated.
	assert.equal(trips[1].articles.length, 1);
	assert.equal(trips[1].articles[0].title, '重庆 & 成都七日游');
});

test('deduplicates province names in trip region labels', () => {
	const label = formatTripRegion([
		{ id: 'cn-yangzhou', name: '扬州', lat: 32.39, lng: 119.41, date: '2025-10', country: 'CN', location: '江苏, 中国' },
		{ id: 'cn-changzhou', name: '常州', lat: 31.81, lng: 119.97, date: '2025-10', country: 'CN', location: '江苏, 中国' },
	]);
	assert.equal(label, '江苏');
});

test('computes travel summary excluding living and hometown anchors', () => {
	const summary = getTravelSummary(samplePlaces);
	assert.equal(summary.visitedCityCount, 6);
	assert.equal(summary.countryCount, 3);
	assert.equal(summary.living?.name, '上海');
	assert.equal(summary.hometown?.name, '六安');
});
