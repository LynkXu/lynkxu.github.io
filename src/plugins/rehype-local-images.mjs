import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_DIR = path.resolve('public');
const REMOTE_CACHE_PATH = path.resolve('src/data/image-dimensions.json');
const localDimensionCache = new Map();
let cachedRemoteData = null;
let cachedRemoteMtimeMs = -1;

function loadRemoteDimensionsCache() {
	try {
		const stat = fs.statSync(REMOTE_CACHE_PATH);
		if (cachedRemoteData && stat.mtimeMs === cachedRemoteMtimeMs) {
			return cachedRemoteData;
		}
		const parsed = JSON.parse(fs.readFileSync(REMOTE_CACHE_PATH, 'utf8'));
		cachedRemoteData = parsed && typeof parsed === 'object' ? parsed : {};
		cachedRemoteMtimeMs = stat.mtimeMs;
		return cachedRemoteData;
	} catch {
		return {};
	}
}

function resolvePublicAssetPath(src) {
	if (typeof src !== 'string' || !src.startsWith('/') || src.startsWith('//')) {
		return null;
	}
	const cleanPath = decodeURIComponent(src.split(/[?#]/)[0]);
	const fullPath = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
	if (!fullPath.startsWith(PUBLIC_DIR + path.sep)) return null;
	if (!fs.existsSync(fullPath)) return null;
	return fullPath;
}

function parsePositiveInt(value) {
	const num = Number.parseInt(String(value ?? ''), 10);
	return Number.isFinite(num) && num > 0 ? num : null;
}

function getDimensions(src, remoteCache) {
	if (typeof src !== 'string' || !src) return Promise.resolve(null);

	if (/^https?:\/\//i.test(src)) {
		const entry = remoteCache?.[src];
		const width = parsePositiveInt(entry?.width);
		const height = parsePositiveInt(entry?.height);
		return Promise.resolve(width && height ? { width, height } : null);
	}

	const fullPath = resolvePublicAssetPath(src);
	if (!fullPath) return Promise.resolve(null);

	if (!localDimensionCache.has(fullPath)) {
		localDimensionCache.set(
			fullPath,
			sharp(fullPath)
				.metadata()
				.then((meta) => {
					if (!meta.width || !meta.height) return null;
					// Respect EXIF orientation 5-8 where width/height swap on display
					const rotated = typeof meta.orientation === 'number' && meta.orientation >= 5;
					return rotated
						? { width: meta.height, height: meta.width }
						: { width: meta.width, height: meta.height };
				})
				.catch(() => null),
		);
	}
	return localDimensionCache.get(fullPath);
}

function getClasses(properties) {
	const raw = properties?.className ?? properties?.class;
	if (Array.isArray(raw)) return raw.map(String);
	if (typeof raw === 'string') return raw.split(/\s+/).filter(Boolean);
	return [];
}

function hasInlineTextSiblings(parent) {
	if (!parent || parent.tagName !== 'p' || !Array.isArray(parent.children)) return false;
	return parent.children.some((sibling) => {
		if (sibling.type === 'text') return sibling.value.trim().length > 0;
		if (sibling.type === 'element' && sibling.tagName !== 'img' && sibling.tagName !== 'br') {
			return true;
		}
		return false;
	});
}

function buildFrameStyle(dims) {
	if (!dims) return '';
	return `--img-w: ${dims.width}px; aspect-ratio: ${dims.width} / ${dims.height};`;
}

async function rewriteRawHtmlImages(rawHtml, remoteCache) {
	if (!rawHtml || !rawHtml.includes('<img') || rawHtml.includes('r-img-frame')) return rawHtml;

	const imgRegex = /<img\b([^>]*?)\/?>/gi;
	const matches = [...rawHtml.matchAll(imgRegex)];
	if (matches.length === 0) return rawHtml;

	let out = '';
	let cursor = 0;

	for (const match of matches) {
		const fullTag = match[0];
		const rawAttrs = match[1] || '';
		const startIndex = match.index ?? 0;
		out += rawHtml.slice(cursor, startIndex);
		cursor = startIndex + fullTag.length;

		const srcMatch = rawAttrs.match(/\bsrc=(["'])([^"']+)\1/i);
		const src = srcMatch ? srcMatch[2] : '';

		const widthMatch = rawAttrs.match(/\bwidth=(["']?)(\d+)\1/i);
		const heightMatch = rawAttrs.match(/\bheight=(["']?)(\d+)\1/i);
		const explicitW = widthMatch ? parsePositiveInt(widthMatch[2]) : null;
		const explicitH = heightMatch ? parsePositiveInt(heightMatch[2]) : null;

		const dims =
			explicitW && explicitH
				? { width: explicitW, height: explicitH }
				: await getDimensions(src, remoteCache);

		// Move float alignment classes onto the outer placeholder frame
		const alignClasses = [];
		let attrs = rawAttrs.replace(/\bclass=(["'])([^"']*)\1/i, (_, quote, classVal) => {
			const kept = [];
			for (const token of classVal.split(/\s+/).filter(Boolean)) {
				if (token === 'align-left' || token === 'align-right') {
					alignClasses.push(token);
				} else {
					kept.push(token);
				}
			}
			return kept.length > 0 ? `class=${quote}${kept.join(' ')}${quote}` : '';
		});

		const additions = [];
		if (dims && !widthMatch) additions.push(`width="${dims.width}"`);
		if (dims && !heightMatch) additions.push(`height="${dims.height}"`);
		if (!/\bloading=/i.test(attrs)) additions.push('loading="lazy"');
		if (!/\bdecoding=/i.test(attrs)) additions.push('decoding="async"');

		const cleanedAttrs = attrs.trimEnd();
		const closing = fullTag.endsWith('/>') ? ' />' : '>';
		const rebuiltImg =
			additions.length > 0
				? `<img${cleanedAttrs} ${additions.join(' ')}${closing}`
				: `<img${cleanedAttrs}${closing}`;

		const frameClasses = ['r-img-frame'];
		if (!dims) frameClasses.push('r-img-frame--fallback');
		frameClasses.push(...alignClasses);

		const styleVal = buildFrameStyle(dims);
		const styleAttr = styleVal ? ` style="${styleVal}"` : '';

		out += `<span class="${frameClasses.join(' ')}" data-img-state="loading"${styleAttr}>${rebuiltImg}</span>`;
	}

	out += rawHtml.slice(cursor);
	return out;
}

/**
 * Inject intrinsic `width`, `height`, `loading="lazy"`, and `decoding="async"`
 * onto Markdown images backed by `public/` files or cached remote dimensions,
 * and wrap prose images in a quiet paper placeholder frame (`.r-img-frame`)
 * to prevent layout shift (CLS) while loading.
 */
export default function rehypeLocalImages(options = {}) {
	return async function transform(tree) {
		const remoteCache = options.remoteDimensions ?? loadRemoteDimensionsCache();
		const tasks = [];

		function visit(node) {
			if (!node || !Array.isArray(node.children)) return;

			if (node.type === 'element') {
				const nodeClasses = getClasses(node.properties);
				if (nodeClasses.includes('link-card') || nodeClasses.includes('r-img-frame')) {
					return;
				}
			}

			for (let i = 0; i < node.children.length; i += 1) {
				const child = node.children[i];

				if (child.type === 'raw' && typeof child.value === 'string' && child.value.includes('<img')) {
					tasks.push(
						rewriteRawHtmlImages(child.value, remoteCache).then((nextHtml) => {
							child.value = nextHtml;
						}),
					);
					continue;
				}

				if (child.type === 'element' && child.tagName === 'img') {
					const props = (child.properties ||= {});
					const src = props.src;
					const explicitW = parsePositiveInt(props.width);
					const explicitH = parsePositiveInt(props.height);
					const inlineMode = hasInlineTextSiblings(node);

					const imgClasses = getClasses(props);
					const alignClasses = [];
					const keptImgClasses = [];
					for (const cls of imgClasses) {
						if (cls === 'align-left' || cls === 'align-right') {
							alignClasses.push(cls);
						} else {
							keptImgClasses.push(cls);
						}
					}
					if (alignClasses.length > 0) {
						if (keptImgClasses.length > 0) {
							props.className = keptImgClasses;
						} else {
							delete props.className;
							delete props.class;
						}
					}

					const frameClasses = ['r-img-frame', ...alignClasses];
					if (inlineMode) frameClasses.push('r-img-frame--inline');

					const wrapper = {
						type: 'element',
						tagName: 'span',
						properties: {
							className: frameClasses,
							'data-img-state': 'loading',
						},
						children: [child],
					};
					node.children[i] = wrapper;

					tasks.push(
						(explicitW && explicitH
							? Promise.resolve({ width: explicitW, height: explicitH })
							: getDimensions(src, remoteCache)
						).then((dims) => {
							if (dims) {
								if (props.width == null) props.width = dims.width;
								if (props.height == null) props.height = dims.height;
								wrapper.properties.style = buildFrameStyle(dims);
							} else {
								wrapper.properties.className.push('r-img-frame--fallback');
							}
							if (props.loading == null) props.loading = 'lazy';
							if (props.decoding == null) props.decoding = 'async';
						}),
					);
					continue;
				}

				visit(child);
			}
		}

		visit(tree);
		if (tasks.length > 0) {
			await Promise.all(tasks);
		}
	};
}
