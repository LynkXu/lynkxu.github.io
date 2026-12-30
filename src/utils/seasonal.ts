import { getSiteDateParts } from './date.ts';

export type FestiveSeason = 'christmas' | 'newyear' | 'spring' | null;
export type ActiveFestiveSeason = Exclude<FestiveSeason, null>;
export type HeatmapHolidayKind =
	| 'christmas'
	| 'newyear-eve'
	| 'newyear'
	| 'spring-eve'
	| 'spring'
	| null;

export interface FestiveMeta {
	season: ActiveFestiveSeason;
	favicon: string;
	titleGreeting: string;
	footerTooltip: string;
}

export const FESTIVE_META: Record<ActiveFestiveSeason, FestiveMeta> = {
	christmas: {
		season: 'christmas',
		favicon: '/favicon-christmas.svg',
		titleGreeting: '圣诞愉快',
		footerTooltip: '圣诞愉快 · 冬日安暖',
	},
	newyear: {
		season: 'newyear',
		favicon: '/favicon-newyear.svg',
		titleGreeting: '新年顺遂',
		footerTooltip: '新年顺遂 · 岁启新章',
	},
	spring: {
		season: 'spring',
		favicon: '/favicon-spring.svg',
		titleGreeting: '新春大吉',
		footerTooltip: '新春大吉 · 岁岁平安',
	},
};

export const HEATMAP_HOLIDAY_LABELS: Record<Exclude<HeatmapHolidayKind, null>, string> = {
	christmas: '圣诞快乐',
	'newyear-eve': '跨年夜',
	newyear: '元旦快乐',
	'spring-eve': '除夕夜',
	spring: '春节快乐',
};

/**
 * Official Chinese New Year's Day (正月初一, GB/T 33661-2017 / Asia/Shanghai)
 * for 2025–2035. Years outside this range fall back to Intl Chinese calendar.
 */
export const SPRING_FESTIVAL_DATES: Record<number, readonly [number, number]> = {
	2025: [1, 29],
	2026: [2, 17],
	2027: [2, 6],
	2028: [1, 26],
	2029: [2, 13],
	2030: [2, 3],
	2031: [1, 23],
	2032: [2, 11],
	2033: [1, 31],
	2034: [2, 19],
	2035: [2, 8],
};

function toDayNumber(year: number, month: number, day: number): number {
	return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function getSpringFestivalDayNumber(year: number): number | null {
	const known = SPRING_FESTIVAL_DATES[year];
	if (known) {
		return toDayNumber(year, known[0], known[1]);
	}

	// Fallback outside 2025–2035 using Intl Chinese calendar
	try {
		const fmt = new Intl.DateTimeFormat('en-u-ca-chinese', {
			timeZone: 'Asia/Shanghai',
			month: 'numeric',
			day: 'numeric',
		});
		for (let m = 1; m <= 2; m += 1) {
			const maxDay = m === 1 ? 31 : 29;
			for (let d = 1; d <= maxDay; d += 1) {
				const probe = new Date(Date.UTC(year, m - 1, d, 4, 0, 0));
				if (probe.getUTCMonth() + 1 !== m) continue;
				const parts = fmt.formatToParts(probe);
				const lm = parts.find((p) => p.type === 'month')?.value;
				const ld = parts.find((p) => p.type === 'day')?.value;
				if (lm === '1' && ld === '1') {
					return toDayNumber(year, m, d);
				}
			}
		}
	} catch {
		return null;
	}
	return null;
}

/**
 * Resolve active festive season using Asia/Shanghai calendar dates:
 * - Christmas: Dec 24 – Dec 26
 * - New Year: Dec 27 – Jan 3
 * - Spring Festival (Lunar New Year): earlier of Jan 31 or 除夕 (CNY - 1) through 正月十五 元宵节 (CNY + 14)
 * Supports URL query preview overrides: ?festive=christmas | newyear | spring (cny/lunar) | off
 */
export function resolveFestiveSeason(date: Date = new Date(), search = ''): FestiveSeason {
	if (search) {
		const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
		const override = params.get('festive')?.trim().toLowerCase();
		if (override === 'christmas' || override === 'newyear') return override;
		if (override === 'spring' || override === 'cny' || override === 'lunar') return 'spring';
		if (override === 'off' || override === 'none' || override === 'false') return null;
	}

	const { year, month, day } = getSiteDateParts(date);
	const y = Number(year);
	const m = Number(month);
	const d = Number(day);

	if (m === 12 && d >= 24 && d <= 26) return 'christmas';
	if ((m === 12 && d >= 27) || (m === 1 && d >= 1 && d <= 3)) return 'newyear';

	const cnyDay = getSpringFestivalDayNumber(y);
	if (cnyDay !== null) {
		const currentDay = toDayNumber(y, m, d);
		const startDay = Math.min(toDayNumber(y, 1, 31), cnyDay - 1);
		if (currentDay >= startDay && currentDay <= cnyDay + 14) {
			return 'spring';
		}
	}

	return null;
}

export function getHeatmapHolidayKind(monthDay: string, year?: number): HeatmapHolidayKind {
	if (monthDay === '12-25') return 'christmas';
	if (monthDay === '12-31') return 'newyear-eve';
	if (monthDay === '01-01') return 'newyear';

	if (typeof year === 'number') {
		const cnyDay = getSpringFestivalDayNumber(year);
		if (cnyDay !== null) {
			const [mStr, dStr] = monthDay.split('-');
			const m = Number(mStr);
			const d = Number(dStr);
			if (!Number.isNaN(m) && !Number.isNaN(d)) {
				const cur = toDayNumber(year, m, d);
				if (cur === cnyDay - 1) return 'spring-eve';
				if (cur === cnyDay) return 'spring';
			}
		}
	}

	return null;
}

export function isHolidayMatchingSeason(
	holiday: HeatmapHolidayKind,
	season: FestiveSeason,
): boolean {
	if (!holiday || !season) return false;
	if (season === 'christmas') return holiday === 'christmas';
	if (season === 'newyear') return holiday === 'newyear' || holiday === 'newyear-eve';
	return holiday === 'spring' || holiday === 'spring-eve';
}
