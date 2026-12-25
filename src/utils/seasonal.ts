import { getSiteDateParts } from './date.ts';

export type FestiveSeason = 'christmas' | 'newyear' | null;
export type ActiveFestiveSeason = Exclude<FestiveSeason, null>;
export type HeatmapHolidayKind = 'christmas' | 'newyear-eve' | 'newyear' | null;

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
};

export const HEATMAP_HOLIDAY_LABELS: Record<Exclude<HeatmapHolidayKind, null>, string> = {
	christmas: '圣诞快乐',
	'newyear-eve': '跨年夜',
	newyear: '元旦快乐',
};

/**
 * Resolve active festive season using Asia/Shanghai calendar dates:
 * - Christmas: Dec 24 – Dec 26
 * - New Year: Dec 31 – Jan 3
 * Supports URL query preview overrides: ?festive=christmas | newyear | off
 */
export function resolveFestiveSeason(date: Date = new Date(), search = ''): FestiveSeason {
	if (search) {
		const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
		const override = params.get('festive')?.trim().toLowerCase();
		if (override === 'christmas' || override === 'newyear') return override;
		if (override === 'off' || override === 'none' || override === 'false') return null;
	}

	const { month, day } = getSiteDateParts(date);
	const m = Number(month);
	const d = Number(day);

	if (m === 12 && d >= 24 && d <= 26) return 'christmas';
	if ((m === 12 && d === 31) || (m === 1 && d >= 1 && d <= 3)) return 'newyear';

	return null;
}

export function getHeatmapHolidayKind(monthDay: string): HeatmapHolidayKind {
	if (monthDay === '12-25') return 'christmas';
	if (monthDay === '12-31') return 'newyear-eve';
	if (monthDay === '01-01') return 'newyear';
	return null;
}

export function isHolidayMatchingSeason(
	holiday: HeatmapHolidayKind,
	season: FestiveSeason,
): boolean {
	if (!holiday || !season) return false;
	if (season === 'christmas') return holiday === 'christmas';
	return holiday === 'newyear' || holiday === 'newyear-eve';
}
