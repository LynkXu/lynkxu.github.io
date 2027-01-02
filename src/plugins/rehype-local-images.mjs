import fs from 'node:fs';
import path from 'node:path';
import {
	REMOTE_IMAGE_DIMENSIONS_PATH,
	normalizeDimensions,
	readImageDimensions,
} from '../lib/image-dimensions.mjs';

const PUBLIC_DIR = path.resolve('public');
const ALIGN_CLASSES = new Set(['align-left', 'align-right']);
const SKIP_SUBTREE_CLASSES = ['link-card', 'r-img-frame'];

const localDimensionCache = new Map();
let cachedRemoteData = null;
let cachedRemoteMtimeMs = -1;

function loadRemoteDimensionsCache() {
	try {
		const stat = fs.statSync(REMOTE_IMAGE_DIMENSIONS_PATH);
		if (cachedRemoteData && stat.mtimeMs === cachedRemoteMtimeMs) {
			return cachedRemoteData;
		}
		const parsed = JSON.parse(fs.readFileSync(REMOTE_IMAGE_DIMENSIONS_PATH, 'utf8'));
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

function getDimensions(src, remoteCache) {
	if (typeof src !== 'string' || !src) return Promise.resolve(null);

	if (/^https?:\/\//i.test(src)) {
		const entry = remoteCache?.[src];
		return Promise.resolve(normalizeDimensions(entry?.width, entry?.height));
	}

	const fullPath = resolvePublicAssetPath(src);
	if (!fullPath) return Promise.resolve(null);

	if (!localDimensionCache.has(fullPath)) {
		localDimensionCache.set(fullPath, readImageDimensions(fullPath));
	}
	return localDimensionCache.get(fullPath);
}

function getClasses(properties) {
	const raw = properties?.className ?? properties?.class;
	if (Array.isArray(raw)) return raw.map(String);
	if (typeof raw === 'string') return raw.split(/\s+/).filter(Boolean);
	return [];
}

function splitAlignmentClasses(classTokens) {
	const alignClasses = [];
	const keptClasses = [];
	for (const token of classTokens) {
		if (ALIGN_CLASSES.has(token)) {
			alignClasses.push(token);
		} else {
			keptClasses.push(token);
		}
	}
	return { alignClasses, keptClasses };
}

function hasInlineTextSiblings(parent) {
	if (!parent || parent.tagName !== 'p' || !Array.isArray(parent.children)) return false;
	return parent.children.some((sibling) => {
		if (sibling.type === 'text') return sibling.value.trim().length > 0;
		return sibling.type === 'element' && sibling.tagName !== 'img' && sibling.tagName !== 'br';
	});
}

function buildFrameClasses({ hasDims, alignClasses = [], inlineMode = false }) {
	const classes = ['r-img-frame'];
	if (!hasDims) classes.push('r-img-frame--fallback');
	if (inlineMode) classes.push('r-img-frame--inline');
	classes.push(...alignClasses);
	return classes;
}

function buildFrameStyle(dims) {
	return dims ? `--img-w: ${dims.width}px; aspect-ratio: ${dims.width} / ${dims.height};` : '';
}

async function rewriteRawHtmlImages(rawHtml, remoteCache) {
	if (!rawHtml || !rawHtml.includes('<img') || rawHtml.includes('r-img-frame')) return rawHtml;

	const matches = [...rawHtml.matchAll(/<img\b([^>]*?)\/?>/gi)];
	if (matches.length === 0) return rawHtml;

	let out = '';
	let cursor = 0;

	for (const match of matches) {
		const fullTag = match[0];
		const rawAttrs = match[1] || '';
		const startIndex = match.index ?? 0;
		out += rawHtml.slice(cursor, startIndex);
		cursor = startIndex + fullTag.length;

		const src = rawAttrs.match(/\bsrc=(["'])([^"']+)\1/i)?.[2] || '';
		const widthMatch = rawAttrs.match(/\bwidth=(["']?)(\d+)\1/i);
		const heightMatch = rawAttrs.match(/\bheight=(["']?)(\d+)\1/i);
		const dims =
			normalizeDimensions(widthMatch?.[2], heightMatch?.[2]) ?? (await getDimensions(src, remoteCache));

		let alignClasses = [];
		const attrs = rawAttrs
			.replace(/\s*\bclass=(["'])([^"']*)\1/i, (_, quote, classVal) => {
				const split = splitAlignmentClasses(classVal.split(/\s+/).filter(Boolean));
				alignClasses = split.alignClasses;
				return split.keptClasses.length > 0 ? ` class=${quote}${split.keptClasses.join(' ')}${quote}` : '';
			})
			.trimEnd();

		const additions = [];
		if (dims && !widthMatch) additions.push(`width="${dims.width}"`);
		if (dims && !heightMatch) additions.push(`height="${dims.height}"`);
		if (!/\bloading=/i.test(attrs)) additions.push('loading="lazy"');
		if (!/\bdecoding=/i.test(attrs)) additions.push('decoding="async"');

		const closing = fullTag.endsWith('/>') ? ' />' : '>';
		const rebuiltImg =
			additions.length > 0 ? `<img${attrs} ${additions.join(' ')}${closing}` : `<img${attrs}${closing}`;

		const frameClasses = buildFrameClasses({ hasDims: Boolean(dims), alignClasses });
		const styleVal = buildFrameStyle(dims);
		const styleAttr = styleVal ? ` style="${styleVal}"` : '';

		out += `<span class="${frameClasses.join(' ')}" data-img-state="loading"${styleAttr}>${rebuiltImg}</span>`;
	}

	out += rawHtml.slice(cursor);
	return out;
}

function wrapHastImage(imgNode, parentNode, remoteCache) {
	const props = (imgNode.properties ||= {});
	const explicitDims = normalizeDimensions(props.width, props.height);
	const inlineMode = hasInlineTextSiblings(parentNode);
	const { alignClasses, keptClasses } = splitAlignmentClasses(getClasses(props));

	if (alignClasses.length > 0) {
		if (keptClasses.length > 0) {
			props.className = keptClasses;
		} else {
			delete props.className;
			delete props.class;
		}
	}

	const wrapper = {
		type: 'element',
		tagName: 'span',
		properties: {
			className: buildFrameClasses({ hasDims: true, alignClasses, inlineMode }),
			'data-img-state': 'loading',
		},
		children: [imgNode],
	};

	const task = (explicitDims ? Promise.resolve(explicitDims) : getDimensions(props.src, remoteCache)).then(
		(dims) => {
			if (dims) {
				props.width ??= dims.width;
				props.height ??= dims.height;
				wrapper.properties.style = buildFrameStyle(dims);
			} else {
				wrapper.properties.className.push('r-img-frame--fallback');
			}
			props.loading ??= 'lazy';
			props.decoding ??= 'async';
		},
	);

	return { wrapper, task };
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
				if (SKIP_SUBTREE_CLASSES.some((cls) => nodeClasses.includes(cls))) {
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
					const { wrapper, task } = wrapHastImage(child, node, remoteCache);
					node.children[i] = wrapper;
					tasks.push(task);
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
