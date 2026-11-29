export const SITE_TIME_ZONE = 'Asia/Shanghai';
export const SITE_UTC_OFFSET = '+08:00';

const DATE_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', {
	timeZone: SITE_TIME_ZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h23',
});

export interface SiteDateParts {
	year: string;
	month: string;
	day: string;
	hour: string;
	minute: string;
	second: string;
}

export function getSiteDateParts(input: Date | string | number): SiteDateParts {
	const date = input instanceof Date ? input : new Date(input);
	const parts = DATE_PARTS_FORMATTER.formatToParts(date);
	const values: Record<string, string> = {};

	for (const part of parts) {
		if (part.type !== 'literal') {
			values[part.type] = part.value;
		}
	}

	return {
		year: values.year,
		month: values.month,
		day: values.day,
		hour: values.hour,
		minute: values.minute,
		second: values.second,
	};
}

export function getSiteYear(input: Date | string | number): number {
	return Number(getSiteDateParts(input).year);
}

export function formatSiteDate(input: Date | string | number): string {
	const { year, month, day } = getSiteDateParts(input);
	return `${year}.${month}.${day}`;
}

export function formatSiteMonthDay(input: Date | string | number): string {
	const { month, day } = getSiteDateParts(input);
	return `${month}.${day}`;
}

export function formatSiteDateTime(input: Date | string | number): string {
	const { year, month, day, hour, minute } = getSiteDateParts(input);
	return `${year}.${month}.${day} ${hour}:${minute}`;
}
