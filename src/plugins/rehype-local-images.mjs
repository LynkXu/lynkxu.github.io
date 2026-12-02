import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PUBLIC_DIR = path.resolve('public');
const dimensionCache = new Map();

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

function getDimensions(src) {
	const fullPath = resolvePublicAssetPath(src);
	if (!fullPath) return Promise.resolve(null);

	if (!dimensionCache.has(fullPath)) {
		dimensionCache.set(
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
	return dimensionCache.get(fullPath);
}

async function rewriteRawHtmlImages(rawHtml) {
	if (!rawHtml || !rawHtml.includes('<img')) return rawHtml;

	const imgRegex = /<img\b([^>]*?)\/?>/gi;
	const matches = [...rawHtml.matchAll(imgRegex)];
	if (matches.length === 0) return rawHtml;

	let updated = rawHtml;
	for (const match of matches) {
		const fullTag = match[0];
		const attrs = match[1] || '';
		const srcMatch = attrs.match(/\bsrc=(["'])([^"']+)\1/i);
		if (!srcMatch) continue;

		const dims = await getDimensions(srcMatch[2]);
		const additions = [];
		if (dims && !/\bwidth=/i.test(attrs)) additions.push(`width="${dims.width}"`);
		if (dims && !/\bheight=/i.test(attrs)) additions.push(`height="${dims.height}"`);
		if (!/\bloading=/i.test(attrs)) additions.push('loading="lazy"');
		if (!/\bdecoding=/i.test(attrs)) additions.push('decoding="async"');
		if (additions.length === 0) continue;

		const closing = fullTag.endsWith('/>') ? ' />' : '>';
		const rebuilt = `<img${attrs.trimEnd()} ${additions.join(' ')}${closing}`;
		updated = updated.replace(fullTag, rebuilt);
	}
	return updated;
}

/**
 * Inject intrinsic `width`, `height`, `loading="lazy"`, and `decoding="async"`
 * onto Markdown images backed by `public/` files to prevent layout shift (CLS).
 */
export default function rehypeLocalImages() {
	return async function transform(tree) {
		const tasks = [];

		function visit(node) {
			if (!node || !Array.isArray(node.children)) return;

			for (const child of node.children) {
				if (child.type === 'raw' && typeof child.value === 'string' && child.value.includes('<img')) {
					tasks.push(
						rewriteRawHtmlImages(child.value).then((nextHtml) => {
							child.value = nextHtml;
						}),
					);
					continue;
				}

				if (child.type === 'element' && child.tagName === 'img') {
					const props = (child.properties ||= {});
					const src = props.src;
					tasks.push(
						getDimensions(src).then((dims) => {
							if (dims) {
								if (props.width == null) props.width = dims.width;
								if (props.height == null) props.height = dims.height;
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
