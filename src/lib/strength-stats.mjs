const STRENGTH_SPORT_TYPES = new Set(['WeightTraining', 'Workout']);

export const SPLIT_META = [
	{ key: 'shoulder', label: '肩 / 臂' },
	{ key: 'back', label: '背' },
	{ key: 'chest', label: '胸' },
	{ key: 'other', label: '恢复 / 综合' },
];

export const SPLIT_LABEL_MAP = Object.fromEntries(SPLIT_META.map((s) => [s.key, s.label]));

export function classifyWorkoutSplit(name) {
	const text = String(name || '');
	if (text.includes('肩') || text.includes('臂')) return 'shoulder';
	if (text.includes('背')) return 'back';
	if (text.includes('胸')) return 'chest';
	return 'other';
}

function parseLocalIsoParts(raw) {
	const match = String(raw || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const hour = Number(match[4]);
	const dateObj = new Date(Date.UTC(year, month - 1, day));
	// 0=Mon .. 6=Sun
	const weekday = (dateObj.getUTCDay() + 6) % 7;
	return {
		year,
		month,
		day,
		hour,
		weekday,
		dateKey: `${match[1]}-${match[2]}-${match[3]}`,
		dotDate: `${match[1]}.${match[2]}.${match[3]}`,
		shortDate: `${match[2]}.${match[3]}`,
		utcMs: dateObj.getTime(),
	};
}

function getWeekMondayUtcMs(utcMs) {
	const d = new Date(utcMs);
	const offset = (d.getUTCDay() + 6) % 7;
	return utcMs - offset * 86400000;
}

function buildYearHeatmap(year, dayMap) {
	const start = new Date(Date.UTC(year, 0, 1));
	const startOffset = (start.getUTCDay() + 6) % 7; // Mon=0..Sun=6
	const cells = [];

	for (let i = 0; i < startOffset; i++) {
		cells.push(null);
	}

	for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1)) {
		const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
		const dd = String(d.getUTCDate()).padStart(2, '0');
		const dateKey = `${year}-${mm}-${dd}`;
		const dotDate = `${year}.${mm}.${dd}`;
		const entry = dayMap.get(dateKey);
		if (entry) {
			const level = entry.minutes >= 70 ? 3 : entry.minutes >= 45 ? 2 : 1;
			cells.push({
				dateKey,
				dotDate,
				minutes: entry.minutes,
				count: entry.count,
				level,
				summary: `${dotDate} · ${entry.names.join(' / ')} · ${entry.minutes}m`,
			});
		} else {
			cells.push({
				dateKey,
				dotDate,
				minutes: 0,
				count: 0,
				level: 0,
				summary: `${dotDate} · 休息`,
			});
		}
	}

	const weeks = [];
	for (let i = 0; i < cells.length; i += 7) {
		const slice = cells.slice(i, i + 7);
		while (slice.length < 7) slice.push(null);
		weeks.push(slice);
	}

	// Compute the 1-based week column where each month (1..12) first appears
	const monthMarkers = [];
	const seenMonths = new Set();
	weeks.forEach((week, colIdx) => {
		for (const cell of week) {
			if (!cell) continue;
			const m = Number(cell.dateKey.slice(5, 7));
			if (!seenMonths.has(m)) {
				seenMonths.add(m);
				monthMarkers.push({ month: m, label: `${m}月`, col: colIdx + 1 });
			}
		}
	});

	return { weeks, monthMarkers };
}

export function buildStrengthStats(activities) {
	const raw = (Array.isArray(activities) ? activities : [])
		.filter((a) => STRENGTH_SPORT_TYPES.has(a?.sport_type))
		.map((a) => {
			const parts = parseLocalIsoParts(a.start_date_local || a.start_date);
			if (!parts) return null;
			const seconds = Number(a.moving_time_s || a.elapsed_time_s || 0);
			const minutes = Math.max(0, Math.round(seconds / 60));
			const name = String(a.name || '').trim() || '力量训练';
			const split = classifyWorkoutSplit(name);
			return {
				id: a.id,
				name,
				split,
				splitLabel: SPLIT_LABEL_MAP[split],
				seconds,
				minutes,
				calories: Number(a.calories_kcal) || 0,
				device: String(a.device_name || '').trim(),
				...parts,
			};
		})
		.filter(Boolean)
		.sort((a, b) => b.utcMs - a.utcMs || b.hour - a.hour);

	if (raw.length === 0) {
		return null;
	}

	const totalCount = raw.length;
	const totalSeconds = raw.reduce((s, r) => s + r.seconds, 0);
	const totalHours = Number((totalSeconds / 3600).toFixed(1));
	const minutesSorted = raw.map((r) => r.minutes).sort((a, b) => a - b);
	const avgMinutes = Math.round(totalSeconds / 60 / totalCount);
	const medianMinutes = minutesSorted[Math.floor(minutesSorted.length / 2)];

	let longestSession = raw[0];
	for (const r of raw) {
		if (r.minutes > longestSession.minutes) longestSession = r;
	}

	// Unique sorted training days for gap calculation
	const uniqueDayMs = [...new Set(raw.map((r) => r.utcMs))].sort((a, b) => a - b);
	let avgGapDays = 0;
	if (uniqueDayMs.length > 1) {
		let gapSum = 0;
		for (let i = 1; i < uniqueDayMs.length; i++) {
			gapSum += (uniqueDayMs[i] - uniqueDayMs[i - 1]) / 86400000;
		}
		avgGapDays = Number((gapSum / (uniqueDayMs.length - 1)).toFixed(1));
	}

	// Weekly frequency & max consecutive weeks
	const weekMondays = [...new Set(raw.map((r) => getWeekMondayUtcMs(r.utcMs)))].sort((a, b) => a - b);
	const activeWeeks = weekMondays.length;
	let maxConsecutiveWeeks = activeWeeks > 0 ? 1 : 0;
	let currentStreak = 1;
	for (let i = 1; i < weekMondays.length; i++) {
		if (Math.round((weekMondays[i] - weekMondays[i - 1]) / 86400000) === 7) {
			currentStreak += 1;
			if (currentStreak > maxConsecutiveWeeks) maxConsecutiveWeeks = currentStreak;
		} else {
			currentStreak = 1;
		}
	}

	const firstItem = raw[raw.length - 1];
	const latestItem = raw[0];
	const spanWeeks = Math.max(1, Math.round((latestItem.utcMs - firstItem.utcMs) / (7 * 86400000)) + 1);
	const avgPerWeek = Number((totalCount / spanWeeks).toFixed(1));

	// Per-year maps (heatmap + monthly charts)
	const yearsSet = new Set(raw.map((r) => r.year));
	const years = [...yearsSet].sort((a, b) => b - a);

	const dayMap = new Map();
	for (const r of raw) {
		const prev = dayMap.get(r.dateKey);
		if (prev) {
			prev.minutes += r.minutes;
			prev.count += 1;
			if (!prev.names.includes(r.name)) prev.names.push(r.name);
		} else {
			dayMap.set(r.dateKey, { minutes: r.minutes, count: 1, names: [r.name] });
		}
	}

	const byYear = {};
	for (const year of years) {
		const yearItems = raw.filter((r) => r.year === year);
		const monthAgg = Array.from({ length: 12 }, () => ({ count: 0, seconds: 0 }));
		for (const r of yearItems) {
			monthAgg[r.month - 1].count += 1;
			monthAgg[r.month - 1].seconds += r.seconds;
		}
		const heatmap = buildYearHeatmap(year, dayMap);
		byYear[String(year)] = {
			year,
			count: yearItems.length,
			hours: Number((yearItems.reduce((s, r) => s + r.seconds, 0) / 3600).toFixed(1)),
			heatmapWeeks: heatmap.weeks,
			heatmapMonthMarkers: heatmap.monthMarkers,
			monthlyCount: monthAgg.map((m, idx) => ({
				label: `${String(idx + 1).padStart(2, '0')}月`,
				value: m.count,
				displayValue: `${m.count} 次`,
			})),
			monthlyHours: monthAgg.map((m, idx) => {
				const h = Number((m.seconds / 3600).toFixed(1));
				return {
					label: `${String(idx + 1).padStart(2, '0')}月`,
					value: h,
					displayValue: `${h} h`,
				};
			}),
		};
	}

	// Weekday distribution
	const weekdayLabels = ['一', '二', '三', '四', '五', '六', '日'];
	const weekdayCounts = Array(7).fill(0);
	for (const r of raw) weekdayCounts[r.weekday] += 1;
	const maxWeekday = Math.max(...weekdayCounts, 1);
	const topWeekdayThreshold = [...weekdayCounts].sort((a, b) => b - a)[2] ?? maxWeekday;
	const weekdays = weekdayLabels.map((label, idx) => ({
		label,
		count: weekdayCounts[idx],
		barPct: weekdayCounts[idx] > 0 ? Math.max(10, Math.round((weekdayCounts[idx] / maxWeekday) * 100)) : 0,
		isPeak: weekdayCounts[idx] >= topWeekdayThreshold && weekdayCounts[idx] > 0,
	}));
	const topDaysText = weekdays
		.filter((w) => w.isPeak)
		.map((w) => w.label)
		.join(' / ');

	// Time-of-day distribution (07:00 - 22:00)
	const hourCounts = new Map();
	for (const r of raw) {
		hourCounts.set(r.hour, (hourCounts.get(r.hour) || 0) + 1);
	}
	let peakHour = 18;
	let peakHourCount = 0;
	for (const [h, c] of hourCounts.entries()) {
		if (c > peakHourCount) {
			peakHour = h;
			peakHourCount = c;
		}
	}
	const timeSlots = Array.from({ length: 16 }, (_, idx) => {
		const hour = idx + 7;
		const count = hourCounts.get(hour) || 0;
		return {
			hour,
			label: `${String(hour).padStart(2, '0')}:00`,
			count,
			barPct: count > 0 ? Math.max(8, Math.round((count / Math.max(peakHourCount, 1)) * 100)) : 3,
			isPeak: count >= Math.max(1, peakHourCount * 0.5),
		};
	});

	// Split breakdown
	const splitCounts = Object.fromEntries(SPLIT_META.map((s) => [s.key, 0]));
	for (const r of raw) splitCounts[r.split] += 1;
	const maxSplit = Math.max(...Object.values(splitCounts), 1);
	const splits = SPLIT_META.map((s) => ({
		key: s.key,
		label: s.label,
		count: splitCounts[s.key],
		pct: Math.round((splitCounts[s.key] / totalCount) * 100),
		barPct: Math.round((splitCounts[s.key] / maxSplit) * 100),
	})).sort((a, b) => b.count - a.count);

	const recentSessions = raw.slice(0, 60).map((r) => ({
		date: r.dotDate,
		shortDate: r.shortDate,
		name: r.name,
		minutes: r.minutes,
		split: r.split,
		splitLabel: r.splitLabel,
	}));

	return {
		summary: {
			totalCount,
			totalHours,
			avgMinutes,
			medianMinutes,
			avgPerWeek,
			avgGapDays,
			activeWeeks,
			maxConsecutiveWeeks,
			firstDate: firstItem.dotDate,
			latestDate: latestItem.dotDate,
			longestSession: {
				minutes: longestSession.minutes,
				date: longestSession.dotDate,
				shortDate: longestSession.shortDate,
				name: longestSession.name,
			},
		},
		years: years.map(String),
		initialYear: String(years[0]),
		byYear,
		weekdays,
		topDaysText: topDaysText ? `周${topDaysText}高频` : '',
		timeSlots,
		peakHourLabel: `${String(peakHour).padStart(2, '0')}:00`,
		peakHourCount,
		splits,
		recentSessions,
	};
}
