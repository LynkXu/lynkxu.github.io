import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const CONTENT_DIRS = [path.resolve('src/content/blog'), path.resolve('src/content/page')];
const CACHE_PATH = path.resolve('src/data/image-dimensions.json');
const FETCH_TIMEOUT_MS = 15000;
const CONCURRENCY = 4;

async function walkMarkdownFiles(dir) {
	let entries = [];
	try {
		entries = await fs.readdir(dir, { withFileTypes: true });
	} catch {
		return [];
	}

	const files = [];
	for (const entry of entries) {
		if (entry.name.startsWith('.')) continue;
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...(await walkMarkdownFiles(fullPath)));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			files.push(fullPath);
		}
	}
	return files;
}

export function extractRemoteImageUrls(content) {
	const stripped = String(content || '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/```[\s\S]*?```/g, '');
	const urls = new Set();

	// Markdown image syntax: ![alt](https://... "optional title")
	const mdRegex = /!\[[^\]]*\]\(\s*(<?https?:\/\/[^)\s>]+>?)(?:\s+["'][^"']*["'])?\s*\)/g;
	for (const match of stripped.matchAll(mdRegex)) {
		const url = match[1].replace(/^<|>$/g, '').trim();
		if (url) urls.add(url);
	}

	// Raw HTML <img ... src="https://...">
	const htmlImgRegex = /<img\b[^>]*\bsrc=(["'])(https?:\/\/[^"']+)\1[^>]*>/gi;
	for (const match of stripped.matchAll(htmlImgRegex)) {
		const url = match[2].trim();
		if (url) urls.add(url);
	}

	return urls;
}

export function findUncachedUrls(urls, cache, refresh = false) {
	return Array.from(urls)
		.sort()
		.filter((url) => refresh || !(cache?.[url]?.width > 0 && cache?.[url]?.height > 0));
}

function getStagedMarkdownFiles() {
	try {
		const out = execFileSync(
			'git',
			['diff', '--cached', '--name-only', '--diff-filter=ACMR', '--', 'src/content/blog', 'src/content/page'],
			{ encoding: 'utf8' },
		);
		return out
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter((file) => /\.(md|mdx)$/i.test(file));
	} catch {
		return [];
	}
}

function readStagedFileContent(repoRelPath) {
	try {
		return execFileSync('git', ['show', `:${repoRelPath}`], { encoding: 'utf8' });
	} catch {
		return null;
	}
}

async function loadCache() {
	try {
		const raw = await fs.readFile(CACHE_PATH, 'utf8');
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed === 'object' ? parsed : {};
	} catch {
		return {};
	}
}

async function probeRemoteDimensions(url) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const res = await fetch(url, {
			signal: controller.signal,
			redirect: 'follow',
			headers: {
				'user-agent': 'Mozilla/5.0 (compatible; LynkXuBlogBot/1.0)',
				accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
			},
		});
		if (!res.ok) return null;
		const arrayBuf = await res.arrayBuffer();
		const meta = await sharp(Buffer.from(arrayBuf)).metadata();
		if (!meta.width || !meta.height) return null;
		const rotated = typeof meta.orientation === 'number' && meta.orientation >= 5;
		return rotated
			? { width: meta.height, height: meta.width }
			: { width: meta.width, height: meta.height };
	} catch {
		return null;
	} finally {
		clearTimeout(timeout);
	}
}

async function runWithConcurrency(items, limit, worker) {
	const queue = [...items];
	const runners = Array.from({ length: Math.min(limit, queue.length) }, async () => {
		while (queue.length > 0) {
			const item = queue.shift();
			if (item !== undefined) {
				await worker(item);
			}
		}
	});
	await Promise.all(runners);
}

async function collectUrls({ staged }) {
	const urls = new Set();

	if (staged) {
		const stagedFiles = getStagedMarkdownFiles();
		for (const file of stagedFiles) {
			const content = readStagedFileContent(file);
			if (content == null) continue;
			for (const url of extractRemoteImageUrls(content)) {
				urls.add(url);
			}
		}
		return { urls, scannedFiles: stagedFiles.length };
	}

	let scannedFiles = 0;
	for (const dir of CONTENT_DIRS) {
		const files = await walkMarkdownFiles(dir);
		scannedFiles += files.length;
		for (const file of files) {
			const content = await fs.readFile(file, 'utf8');
			for (const url of extractRemoteImageUrls(content)) {
				urls.add(url);
			}
		}
	}
	return { urls, scannedFiles };
}

async function main() {
	const refresh = process.argv.includes('--refresh');
	const staged = process.argv.includes('--staged');
	const quietNoop = process.argv.includes('--quiet-noop');

	const { urls, scannedFiles } = await collectUrls({ staged });
	if (staged && scannedFiles === 0) {
		return;
	}

	const cache = await loadCache();
	const pending = findUncachedUrls(urls, cache, refresh);

	if (pending.length === 0) {
		if (!quietNoop) {
			console.log(
				`[image-dimensions] Up to date (${Object.keys(cache).length} cached, 0 new remote images).`,
			);
		}
		return;
	}

	let updated = 0;
	let failed = 0;

	await runWithConcurrency(pending, CONCURRENCY, async (url) => {
		console.log(`[image-dimensions] Probing ${url}`);
		const dims = await probeRemoteDimensions(url);
		if (dims) {
			cache[url] = dims;
			updated++;
			console.log(`[image-dimensions] Cached ${dims.width}x${dims.height}: ${url}`);
		} else {
			failed++;
			console.warn(`[image-dimensions] Skipped (unavailable): ${url}`);
		}
	});

	if (updated > 0) {
		const sortedCache = Object.fromEntries(
			Object.entries(cache).sort(([a], [b]) => a.localeCompare(b)),
		);
		await fs.mkdir(path.dirname(CACHE_PATH), { recursive: true });
		await fs.writeFile(CACHE_PATH, `${JSON.stringify(sortedCache, null, 2)}\n`, 'utf8');
		await fs.rm(path.resolve('.astro/data-store.json'), { force: true }).catch(() => {});
	}

	console.log(
		`[image-dimensions] Done (${Object.keys(cache).length} cached, ${updated} updated, ${failed} failed).`,
	);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	main().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}
