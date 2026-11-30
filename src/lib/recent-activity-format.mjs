const SITE_TIME_ZONE = 'Asia/Shanghai';

const DATE_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', {
	timeZone: SITE_TIME_ZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
});

export function getDotDateParts(input) {
	const date = input instanceof Date ? input : new Date(input);
	if (!Number.isFinite(date.getTime())) return null;
	const parts = DATE_PARTS_FORMATTER.formatToParts(date);
	const map = {};
	for (const part of parts) {
		if (part.type !== 'literal') map[part.type] = part.value;
	}
	return {
		year: map.year,
		month: map.month,
		day: map.day,
		full: `${map.year}.${map.month}.${map.day}`,
		short: `${map.month}.${map.day}`,
	};
}

export function formatDotDate(input) {
	return getDotDateParts(input)?.full ?? '';
}

export function cleanMemoExcerpt(raw, maxLength = 88) {
	const plain = String(raw || '')
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/!\[[^\]]*]\([^)]+\)/g, ' ')
		.replace(/\[([^\]]+)]\([^)]+\)/g, '$1')
		.replace(/<[^>]+>/g, ' ')
		.replace(/https?:\/\/\S+/g, ' ')
		.replace(/:[a-zA-Z0-9_+-]+:/g, ' ')
		.replace(/[#>*_`~-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	if (!plain) return '';
	return plain.length > maxLength ? `${plain.slice(0, maxLength).trim()}…` : plain;
}

export function formatSportDuration(seconds) {
	const totalSeconds = Number(seconds);
	if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '';
	if (totalSeconds < 60) return `${Math.round(totalSeconds)}s`;
	const totalMinutes = Math.round(totalSeconds / 60);
	if (totalMinutes < 60) return `${totalMinutes}m`;
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return minutes > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${hours}h`;
}

export function formatSportDistance(meters) {
	const value = Number(meters);
	if (!Number.isFinite(value) || value <= 0) return '';
	const km = value / 1000;
	const formatted = km >= 10 ? km.toFixed(1) : km.toFixed(2).replace(/\.?0+$/, '');
	return `${formatted} km`;
}

const SPORT_TYPE_LABELS = {
	Run: '跑步',
	TrailRun: '越野跑',
	VirtualRun: '虚拟跑',
	Ride: '骑行',
	VirtualRide: '室内骑行',
	GravelRide: '砾石骑行',
	WeightTraining: '力量训练',
	Swim: '游泳',
	Walk: '步行',
	Hike: '徒步',
	Workout: '训练',
	Badminton: '羽毛球',
	Yoga: '瑜伽',
};

const SPORT_SHORT_LABELS = {
	Run: '跑步',
	TrailRun: '越野跑',
	VirtualRun: '跑步',
	Ride: '骑行',
	VirtualRide: '骑行',
	GravelRide: '骑行',
	WeightTraining: '力量',
	Swim: '游泳',
	Walk: '步行',
	Hike: '徒步',
	Workout: '训练',
	Badminton: '羽毛球',
	Yoga: '瑜伽',
};

export function getSportTypeLabel(sportType) {
	return SPORT_TYPE_LABELS[sportType] || sportType || '运动';
}

export function getSportShortLabel(sportType) {
	return SPORT_SHORT_LABELS[sportType] || getSportTypeLabel(sportType);
}

export function buildMemoSnapshot(gossips) {
	if (!Array.isArray(gossips) || gossips.length === 0) return null;

	const sorted = [...gossips].sort(
		(a, b) => new Date(b.data.pubDate).getTime() - new Date(a.data.pubDate).getTime(),
	);
	const latest = sorted[0];
	const date = new Date(latest.data.pubDate);
	const dateParts = getDotDateParts(date);
	if (!dateParts) return null;

	const attachments = Array.isArray(latest._raw?.media_attachments)
		? latest._raw.media_attachments
		: [];
	const firstImage = attachments.find(
		(item) => item && (!item.type || item.type === 'image') && (item.preview_url || item.url),
	);
	const imageUrl = firstImage?.preview_url || firstImage?.url || latest.data?.image || '';
	const imageCount = attachments.length > 0 ? attachments.length : imageUrl ? 1 : 0;

	const text = cleanMemoExcerpt(latest.body, 96) || (imageCount > 0 ? '分享了图片' : '新碎语');
	const stampText = cleanMemoExcerpt(latest.body, 22) || (imageCount > 0 ? '分享了图片' : '新碎语');

	return {
		text,
		stampText,
		imageUrl,
		imageCount,
		sortTime: date.getTime(),
		dateLabel: dateParts.full,
		shortDate: dateParts.short,
		dateTime: date.toISOString(),
		href: '/shuoshuo',
	};
}

export function buildSportSnapshot(activities) {
	if (!Array.isArray(activities) || activities.length === 0) return null;

	const valid = activities
		.map((activity) => {
			const rawDate = activity?.start_date || activity?.start_date_local;
			const ts = rawDate ? new Date(rawDate).getTime() : NaN;
			return { activity, ts };
		})
		.filter((entry) => Number.isFinite(entry.ts))
		.sort((a, b) => b.ts - a.ts);

	if (valid.length === 0) return null;

	const { activity, ts } = valid[0];
	const date = new Date(ts);
	const dateParts = getDotDateParts(date);
	if (!dateParts) return null;

	const sportLabel = getSportTypeLabel(activity.sport_type);
	const shortLabel = getSportShortLabel(activity.sport_type);
	const name = String(activity.name || '').trim() || sportLabel;
	const distanceText = formatSportDistance(activity.distance_m);
	const durationText = formatSportDuration(activity.moving_time_s || activity.elapsed_time_s);
	const caloriesText =
		Number.isFinite(Number(activity.calories_kcal)) && Number(activity.calories_kcal) > 0
			? `${Math.round(Number(activity.calories_kcal))} kcal`
			: '';

	const compactMetric = distanceText
		? [distanceText, durationText].filter(Boolean).join(' · ')
		: [shortLabel, durationText].filter(Boolean).join(' · ');

	const detailMetric = distanceText
		? [distanceText, durationText, activity.device_name || ''].filter(Boolean).join(' · ')
		: [durationText, caloriesText, activity.device_name || ''].filter(Boolean).join(' · ');

	const stampText = distanceText
		? `${shortLabel} ${distanceText}`
		: `${name} · ${durationText || shortLabel}`;

	let heroValue = '';
	let heroUnit = '';
	if (Number(activity.distance_m) > 0) {
		const km = Number(activity.distance_m) / 1000;
		heroValue = km >= 10 ? km.toFixed(1) : km.toFixed(2).replace(/\.?0+$/, '');
		heroUnit = 'km';
	} else {
		const mins = Math.round(Number(activity.moving_time_s || activity.elapsed_time_s || 0) / 60);
		heroValue = mins > 0 ? String(mins) : '--';
		heroUnit = 'min';
	}

	return {
		name,
		sportLabel,
		heroValue,
		heroUnit,
		compactMetric,
		detailMetric,
		stampText,
		sortTime: ts,
		dateLabel: dateParts.full,
		shortDate: dateParts.short,
		dateTime: date.toISOString(),
		href: '/sports',
	};
}

export function buildMediaSnapshot(records) {
	if (!Array.isArray(records) || records.length === 0) return null;

	const valid = records
		.map((record) => ({
			record,
			ts: record?.createdTime ? new Date(record.createdTime).getTime() : NaN,
		}))
		.filter((entry) => Number.isFinite(entry.ts))
		.sort((a, b) => b.ts - a.ts);

	if (valid.length === 0) return null;

	const { record, ts } = valid[0];
	const date = new Date(ts);
	const dateParts = getDotDateParts(date);
	if (!dateParts) return null;

	const starsCount =
		typeof record.stars === 'number' && record.stars > 0 ? record.stars : 0;
	const starsText = starsCount > 0 ? '★'.repeat(starsCount) : '';

	return {
		title: record.title,
		statusLabel: record.statusLabel,
		kindLabel: record.kindLabel,
		starsCount,
		starsText,
		coverUrl: record.coverUrl || '',
		stampText: `${record.statusLabel}《${record.title}》`,
		sortTime: ts,
		dateLabel: dateParts.full,
		shortDate: dateParts.short,
		dateTime: date.toISOString(),
		href: '/media',
	};
}

function parseTravelDateKey(rawDate) {
	const match = String(rawDate || '').match(/^(\d{4})(?:[-.](\d{2}))?/);
	if (!match) return null;
	const year = match[1];
	const month = match[2] || '';
	const key = month ? `${year}-${month}` : year;
	const sortDate = month
		? new Date(`${year}-${month}-01T00:00:00+08:00`)
		: new Date(`${year}-01-01T00:00:00+08:00`);
	return {
		key,
		sortTime: sortDate.getTime(),
		dateLabel: month ? `${year}.${month}` : year,
		shortDate: month ? `${year}.${month}` : year,
		dateTime: key,
	};
}

export function buildTravelSnapshot(places, articlesByPlace = {}) {
	if (!Array.isArray(places) || places.length === 0) return null;

	const visited = places
		.filter((place) => !place?.status)
		.map((place) => ({ place, parsed: parseTravelDateKey(place.date) }))
		.filter((entry) => entry.parsed !== null);

	if (visited.length === 0) return null;

	let latestKey = visited[0].parsed.key;
	for (const entry of visited) {
		if (entry.parsed.key.localeCompare(latestKey) > 0) {
			latestKey = entry.parsed.key;
		}
	}

	const group = visited.filter((entry) => entry.parsed.key === latestKey);
	const firstParsed = group[0].parsed;
	const names = group.map((entry) => entry.place.name).filter(Boolean);

	let linkedArticle = null;
	for (const entry of group) {
		const list = articlesByPlace[entry.place.id];
		if (Array.isArray(list) && list.length > 0) {
			linkedArticle = list[0];
			break;
		}
	}

	const placesLabel = names.join(' · ');
	const firstPlace = group[0].place;
	let coordsLabel = '';
	if (Number.isFinite(Number(firstPlace?.lat)) && Number.isFinite(Number(firstPlace?.lng))) {
		const lat = Number(firstPlace.lat);
		const lng = Number(firstPlace.lng);
		coordsLabel = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lng).toFixed(1)}°${lng >= 0 ? 'E' : 'W'}`;
	}

	return {
		placesLabel,
		cityCount: names.length,
		totalCities: visited.length,
		coordsLabel,
		articleTitle: linkedArticle?.data?.title || '',
		stampText: placesLabel,
		sortTime: firstParsed.sortTime,
		dateLabel: firstParsed.dateLabel,
		shortDate: firstParsed.shortDate,
		dateTime: firstParsed.dateTime,
		href: '/travel',
	};
}

export function buildPhotoSnapshot(photos) {
	if (!Array.isArray(photos) || photos.length === 0) return null;

	const withExifDate = photos
		.map((photo) => {
			const raw = photo?.exif?.DateTimeOriginal;
			const ts = raw ? new Date(raw).getTime() : NaN;
			return { photo, ts };
		})
		.filter((entry) => Number.isFinite(entry.ts))
		.sort((a, b) => b.ts - a.ts);

	if (withExifDate.length === 0) return null;

	const latest = withExifDate[0];
	const latestDate = new Date(latest.ts);
	const dateParts = getDotDateParts(latestDate);
	if (!dateParts) return null;

	const sameDayCount = withExifDate.filter(
		(entry) => formatDotDate(new Date(entry.ts)) === dateParts.full,
	).length;

	const rawModel = String(latest.photo.exif?.Model || '').trim();
	const model = rawModel.replace(/^(Apple|Canon|Sony|Nikon|Fujifilm)\s+/i, '').trim();

	return {
		latest: latest.photo,
		recentPhotos: withExifDate.slice(0, 2).map((entry) => entry.photo),
		sameDayCount,
		totalCount: photos.length,
		model,
		stampText: `新拍 ${sameDayCount} 张照片`,
		sortTime: latest.ts,
		dateLabel: dateParts.full,
		shortDate: dateParts.short,
		dateTime: latestDate.toISOString(),
		href: '/photography',
	};
}

export function pickLatestStamp(snapshot) {
	const candidates = [
		snapshot.memo && {
			kind: 'memo',
			label: '碎语',
			text: snapshot.memo.stampText,
			shortDate: snapshot.memo.shortDate,
			dateLabel: snapshot.memo.dateLabel,
			dateTime: snapshot.memo.dateTime,
			href: snapshot.memo.href,
			sortTime: snapshot.memo.sortTime,
		},
		snapshot.sport && {
			kind: 'sport',
			label: '运动',
			text: snapshot.sport.stampText,
			shortDate: snapshot.sport.shortDate,
			dateLabel: snapshot.sport.dateLabel,
			dateTime: snapshot.sport.dateTime,
			href: snapshot.sport.href,
			sortTime: snapshot.sport.sortTime,
		},
		snapshot.media && {
			kind: 'media',
			label: '书影音',
			text: snapshot.media.stampText,
			shortDate: snapshot.media.shortDate,
			dateLabel: snapshot.media.dateLabel,
			dateTime: snapshot.media.dateTime,
			href: snapshot.media.href,
			sortTime: snapshot.media.sortTime,
		},
		snapshot.travel && {
			kind: 'travel',
			label: '旅行',
			text: snapshot.travel.stampText,
			shortDate: snapshot.travel.shortDate,
			dateLabel: snapshot.travel.dateLabel,
			dateTime: snapshot.travel.dateTime,
			href: snapshot.travel.href,
			sortTime: snapshot.travel.sortTime,
		},
		snapshot.photo && {
			kind: 'photo',
			label: '摄影',
			text: snapshot.photo.stampText,
			shortDate: snapshot.photo.shortDate,
			dateLabel: snapshot.photo.dateLabel,
			dateTime: snapshot.photo.dateTime,
			href: snapshot.photo.href,
			sortTime: snapshot.photo.sortTime,
		},
	].filter(Boolean);

	if (candidates.length === 0) return null;
	candidates.sort((a, b) => b.sortTime - a.sortTime);
	return candidates[0];
}
