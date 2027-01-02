import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
	REMOTE_IMAGE_DIMENSIONS_PATH,
	normalizeDimensions,
	readImageDimensions,
} from '../src/lib/image-dimensions.mjs';

const CONTENT_DIRS = [path.resolve('src/content/blog'), path.resolve('src/content/page')];
const ASTRO_DATA_STORE_PATH = path.resolve('.astro/data-store.json');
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
		.filter((url) => refresh || !normalizeDimensions(cache?.[url]?.width, cache?.[url]?.height));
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
		const raw = await fs.readFile(REMOTE_IMAGE_DIMENSIONS_PATH, 'utf8');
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
		const buffer = Buffer.from(await res.arrayBuffer());
		return readImageDimensions(buffer);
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
	const addFromContent = (content) => {
		for (const url of extractRemoteImageUrls(content)) {
			urls.add(url);
		}
	};

	if (staged) {
		const stagedFiles = getStagedMarkdownFiles();
		for (const file of stagedFiles) {
			const content = readStagedFileContent(file);
			if (content != null) addFromContent(content);
		}
		return { urls, scannedFiles: stagedFiles.length };
	}

	let scannedFiles = 0;
	for (const dir of CONTENT_DIRS) {
		const files = await walkMarkdownFiles(dir);
		scannedFiles += files.length;
		for (const file of files) {
			addFromContent(await fs.readFile(file, 'utf8'));
		}
	}
	return { urls, scannedFiles };
}

async function main() {
	const refresh = process.argv.includes('--refresh');
	const staged = process.argv.includes('--staged');
	const quietNoop = process.argv.includes('--quiet-noop');

	const { urls, scannedFiles } = await collectUrls({ staged });
	if (staged && scannedFiles === 0) return;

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
		await fs.mkdir(path.dirname(REMOTE_IMAGE_DIMENSIONS_PATH), { recursive: true });
		await fs.writeFile(REMOTE_IMAGE_DIMENSIONS_PATH, `${JSON.stringify(sortedCache, null, 2)}\n`, 'utf8');
		await fs.rm(ASTRO_DATA_STORE_PATH, { force: true }).catch(() => {});
	}

	console.log(
		`[image-dimensions] Done (${Object.keys(cache).length} cached, ${updated} updated, ${failed} failed).`,
	);
}

const isEntrypoint =
	typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
	main().catch((err) => {
		console.error(err);
		process.exit(1);
	});
}
