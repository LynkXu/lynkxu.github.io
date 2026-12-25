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
	assert.equal(resolveFestiveSeason(new Date('2026-12-26T16:00:00Z')), null); // Dec 27 00:00:00 CST
});

test('resolves New Year window across year boundary in Asia/Shanghai (Dec 31 - Jan 3)', () => {
	assert.equal(resolveFestiveSeason(new Date('2026-12-30T15:59:59Z')), null); // Dec 30 23:59:59 CST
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
	assert.equal(resolveFestiveSeason(christmasDay, '?festive=off'), null);
	assert.equal(resolveFestiveSeason(christmasDay, '?festive=newyear'), 'newyear');
});

test('maps heatmap holiday dates and matches active season', () => {
	assert.equal(getHeatmapHolidayKind('12-25'), 'christmas');
	assert.equal(getHeatmapHolidayKind('12-31'), 'newyear-eve');
	assert.equal(getHeatmapHolidayKind('01-01'), 'newyear');
	assert.equal(getHeatmapHolidayKind('12-24'), null);

	assert.equal(isHolidayMatchingSeason('christmas', 'christmas'), true);
	assert.equal(isHolidayMatchingSeason('christmas', 'newyear'), false);
	assert.equal(isHolidayMatchingSeason('newyear-eve', 'newyear'), true);
	assert.equal(isHolidayMatchingSeason('newyear', 'newyear'), true);
	assert.equal(isHolidayMatchingSeason('newyear', null), false);
});

test('festive SVG favicons and WebP ornaments exist and remain lightweight', () => {
	for (const file of ['public/favicon-christmas.svg', 'public/favicon-newyear.svg']) {
		const url = new URL(`../${file}`, import.meta.url);
		assert.equal(existsSync(url), true, `${file} must exist`);
		const content = readFileSync(url, 'utf8');
		assert.match(content, /<svg\b/);
		assert.ok(content.length < 2048, `${file} should stay compact`);
	}

	for (const file of ['public/festive/santa-hat.webp', 'public/festive/newyear-charm.webp']) {
		const url = new URL(`../${file}`, import.meta.url);
		assert.equal(existsSync(url), true, `${file} must exist`);
		assert.ok(statSync(url).size < 25 * 1024, `${file} should stay below 25 KB`);
	}
});
