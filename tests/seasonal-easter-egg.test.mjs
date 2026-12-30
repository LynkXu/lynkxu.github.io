import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import {
	getHeatmapHolidayKind,
	isHolidayMatchingSeason,
	resolveFestiveSeason,
} from '../src/utils/seasonal.ts';

test('resolves Christmas window in Asia/Shanghai (Dec 24 - Dec 26)', () => {
	assert.equal(resolveFestiveSeason(new Date('2026-12-23T15:59:59Z')), null); // Dec 23 23:59:59 CST
	assert.equal(resolveFestiveSeason(new Date('2026-12-23T16:00:00Z')), 'christmas'); // Dec 24 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2026-12-25T04:00:00Z')), 'christmas'); // Dec 25 12:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2026-12-26T15:59:59Z')), 'christmas'); // Dec 26 23:59:59 CST
});

test('resolves New Year window across year boundary in Asia/Shanghai (Dec 27 - Jan 3)', () => {
	assert.equal(resolveFestiveSeason(new Date('2026-12-26T16:00:00Z')), 'newyear'); // Dec 27 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2026-12-30T16:00:00Z')), 'newyear'); // Dec 31 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2026-12-31T16:00:00Z')), 'newyear'); // Jan 1 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2027-01-03T15:59:59Z')), 'newyear'); // Jan 3 23:59:59 CST
	assert.equal(resolveFestiveSeason(new Date('2027-01-03T16:00:00Z')), null); // Jan 4 00:00:00 CST
});

test('respects URL preview query overrides regardless of date', () => {
	const midSummer = new Date('2026-07-15T04:00:00Z');
	const christmasDay = new Date('2026-12-25T04:00:00Z');

	assert.equal(resolveFestiveSeason(midSummer), null);
	assert.equal(resolveFestiveSeason(midSummer, '?festive=christmas'), 'christmas');
	assert.equal(resolveFestiveSeason(midSummer, '?festive=newyear'), 'newyear');
	assert.equal(resolveFestiveSeason(midSummer, '?festive=spring'), 'spring');
	assert.equal(resolveFestiveSeason(midSummer, '?festive=cny'), 'spring');
	assert.equal(resolveFestiveSeason(midSummer, '?festive=lunar'), 'spring');
	assert.equal(resolveFestiveSeason(christmasDay, '?festive=off'), null);
	assert.equal(resolveFestiveSeason(christmasDay, '?festive=newyear'), 'newyear');
});

test('resolves Spring Festival window in Asia/Shanghai (Jan 31 or Lunar Eve to Lantern Festival Day 15)', () => {
	// 2026: CNY is Feb 17 -> Jan 31 through Mar 3 (正月十五)
	assert.equal(resolveFestiveSeason(new Date('2026-01-30T15:59:59Z')), null); // Jan 30 23:59:59 CST
	assert.equal(resolveFestiveSeason(new Date('2026-01-30T16:00:00Z')), 'spring'); // Jan 31 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2026-02-17T04:00:00Z')), 'spring'); // Feb 17 12:00:00 CST (初一)
	assert.equal(resolveFestiveSeason(new Date('2026-03-03T15:59:59Z')), 'spring'); // Mar 3 23:59:59 CST (正月十五元宵)
	assert.equal(resolveFestiveSeason(new Date('2026-03-03T16:00:00Z')), null); // Mar 4 00:00:00 CST (正月十六)

	// 2027: CNY is Feb 6 -> Jan 31 through Feb 20 (正月十五)
	assert.equal(resolveFestiveSeason(new Date('2027-01-30T15:59:59Z')), null); // Jan 30 23:59:59 CST
	assert.equal(resolveFestiveSeason(new Date('2027-01-30T16:00:00Z')), 'spring'); // Jan 31 00:00:00 CST
	assert.equal(resolveFestiveSeason(new Date('2027-02-06T04:00:00Z')), 'spring'); // 初一
	assert.equal(resolveFestiveSeason(new Date('2027-02-20T15:59:59Z')), 'spring'); // 正月十五元宵
	assert.equal(resolveFestiveSeason(new Date('2027-02-20T16:00:00Z')), null); // 正月十六

	// 2028: early CNY on Jan 26 -> starts on Eve (Jan 25) so Eve/Day 1 are never missed, ends Feb 9 (正月十五)
	assert.equal(resolveFestiveSeason(new Date('2028-01-24T15:59:59Z')), null); // Jan 24 23:59:59 CST
	assert.equal(resolveFestiveSeason(new Date('2028-01-24T16:00:00Z')), 'spring'); // Jan 25 00:00:00 CST (除夕)
	assert.equal(resolveFestiveSeason(new Date('2028-02-09T15:59:59Z')), 'spring'); // Feb 9 23:59:59 CST (正月十五元宵)
	assert.equal(resolveFestiveSeason(new Date('2028-02-09T16:00:00Z')), null); // Feb 10 00:00:00 CST (正月十六)
});

test('maps heatmap holiday dates and matches active season', () => {
	assert.equal(getHeatmapHolidayKind('12-25'), 'christmas');
	assert.equal(getHeatmapHolidayKind('12-31'), 'newyear-eve');
	assert.equal(getHeatmapHolidayKind('01-01'), 'newyear');
	assert.equal(getHeatmapHolidayKind('02-05', 2027), 'spring-eve');
	assert.equal(getHeatmapHolidayKind('02-06', 2027), 'spring');
	assert.equal(getHeatmapHolidayKind('12-24'), null);

	assert.equal(isHolidayMatchingSeason('christmas', 'christmas'), true);
	assert.equal(isHolidayMatchingSeason('christmas', 'newyear'), false);
	assert.equal(isHolidayMatchingSeason('newyear-eve', 'newyear'), true);
	assert.equal(isHolidayMatchingSeason('newyear', 'newyear'), true);
	assert.equal(isHolidayMatchingSeason('spring-eve', 'spring'), true);
	assert.equal(isHolidayMatchingSeason('spring', 'spring'), true);
	assert.equal(isHolidayMatchingSeason('spring', 'newyear'), false);
	assert.equal(isHolidayMatchingSeason('newyear', null), false);
});

test('festive SVG favicons and WebP ornaments exist and remain lightweight', () => {
	for (const file of [
		'public/favicon-christmas.svg',
		'public/favicon-newyear.svg',
		'public/favicon-spring.svg',
	]) {
		const url = new URL(`../${file}`, import.meta.url);
		assert.equal(existsSync(url), true, `${file} must exist`);
		const content = readFileSync(url, 'utf8');
		assert.match(content, /<svg\b/);
		assert.ok(content.length < 2048, `${file} should stay compact`);
	}

	for (const file of [
		'public/festive/santa-hat.webp',
		'public/festive/newyear-charm.webp',
		'public/festive/spring-lantern.webp',
		'public/festive/spring-lantern-sub.webp',
	]) {
		const url = new URL(`../${file}`, import.meta.url);
		assert.equal(existsSync(url), true, `${file} must exist`);
		assert.ok(statSync(url).size < 25 * 1024, `${file} should stay below 25 KB`);
	}
});
