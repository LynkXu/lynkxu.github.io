import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const SITE_TIME_ZONE = 'Asia/Shanghai';
const SITE_UTC_OFFSET = '+08:00';
const EMPTY_TREE_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const BLOG_PREFIX = 'src/content/blog/';

const FRONTMATTER_REGEX = /^(---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/;
const DRAFT_TRUE_REGEX = /^[ \t]*draft[ \t]*:[ \t]*(?:true|['"]true['"])[ \t]*(?:#.*)?$/im;
const PUBDATE_LINE_REGEX = /^[ \t]*pubDate[ \t]*:[ \t]*(.+?)[ \t]*$/m;
const DATE_ONLY_PUBDATE_REGEX =
	/^([ \t]*pubDate[ \t]*:[ \t]*)(['"]?)(\d{4}-\d{2}-\d{2})\2([ \t]*(?:#.*)?)$/m;

const SHANGHAI_TIME_FORMATTER = new Intl.DateTimeFormat('en-CA', {
	timeZone: SITE_TIME_ZONE,
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h23',
});

export function formatShanghaiTime(now = new Date()) {
	const parts = SHANGHAI_TIME_FORMATTER.formatToParts(now);
	const values = {};
	for (const part of parts) {
		if (part.type !== 'literal') {
			values[part.type] = part.value;
		}
	}
	return `${values.hour}:${values.minute}:${values.second}${SITE_UTC_OFFSET}`;
}

export function isDraftMarkdown(markdown) {
	const match = markdown.match(FRONTMATTER_REGEX);
	if (!match) return false;
	return DRAFT_TRUE_REGEX.test(match[2]);
}

export function stampPubDateInMarkdown(markdown, now = new Date(), options = {}) {
	const { includeDrafts = false } = options;
	const match = markdown.match(FRONTMATTER_REGEX);
	if (!match) {
		return { changed: false, reason: 'no-frontmatter', content: markdown };
	}

	const [fullMatch, openDelim, fmBody, closeDelim] = match;
	if (!includeDrafts && DRAFT_TRUE_REGEX.test(fmBody)) {
		return { changed: false, reason: 'draft', content: markdown };
	}

	if (!PUBDATE_LINE_REGEX.test(fmBody)) {
		return { changed: false, reason: 'no-pubdate', content: markdown };
	}

	const dateOnlyMatch = fmBody.match(DATE_ONLY_PUBDATE_REGEX);
	if (!dateOnlyMatch) {
		return { changed: false, reason: 'already-has-time', content: markdown };
	}

	const [, prefix, quote, datePart, suffix] = dateOnlyMatch;
	const stampedValue = `${datePart}T${formatShanghaiTime(now)}`;
	const nextFmBody = fmBody.replace(
		DATE_ONLY_PUBDATE_REGEX,
		`${prefix}${quote}${stampedValue}${quote}${suffix}`,
	);
	const nextMarkdown =
		openDelim + nextFmBody + closeDelim + markdown.slice(fullMatch.length);

	return {
		changed: true,
		reason: 'stamped',
		content: nextMarkdown,
		before: datePart,
		after: stampedValue,
	};
}

export function isBlogMarkdownPath(filePath) {
	const normalized = filePath.split(path.sep).join('/');
	if (!normalized.startsWith(BLOG_PREFIX)) return false;
	if (normalized.includes('/.obsidian/')) return false;
	return /\.(md|mdx)$/i.test(normalized);
}

export function parseNameStatusZ(rawOutput) {
	if (!rawOutput) return [];
	const tokens = rawOutput.split('\0');
	const entries = [];

	let i = 0;
	while (i < tokens.length) {
		const statusToken = tokens[i];
		if (!statusToken) {
			i += 1;
			continue;
		}
		const code = statusToken[0];
		if (code === 'R' || code === 'C') {
			const oldPath = tokens[i + 1];
			const newPath = tokens[i + 2];
			if (oldPath && newPath) {
				entries.push({ status: statusToken, oldPath, path: newPath });
			}
			i += 3;
		} else {
			const filePath = tokens[i + 1];
			if (filePath) {
				entries.push({ status: statusToken, path: filePath });
			}
			i += 2;
		}
	}

	return entries.filter((entry) => isBlogMarkdownPath(entry.path));
}

function isAllZeroSha(sha) {
	return /^[0]{40}$/.test(sha);
}

function git(args, cwd = process.cwd()) {
	return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
		cwd,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});
}

function readGitBlob(rev, filePath, cwd = process.cwd()) {
	try {
		return git(['show', `${rev}:${filePath}`], cwd);
	} catch {
		return null;
	}
}

export function findNewlyPublishedFiles({ baseSha, headSha = 'HEAD', cwd = process.cwd() }) {
	const base = !baseSha || isAllZeroSha(baseSha) ? EMPTY_TREE_SHA : baseSha;
	const head = headSha || 'HEAD';

	const rawDiff = git(['diff', '-z', '--name-status', '-M', base, head, '--', BLOG_PREFIX], cwd);
	const entries = parseNameStatusZ(rawDiff);
	const targets = [];

	for (const entry of entries) {
		const code = entry.status[0];
		if (code === 'A') {
			targets.push(entry.path);
			continue;
		}
		if (code === 'M' || code === 'R') {
			const prevPath = code === 'R' ? entry.oldPath : entry.path;
			const oldContent = readGitBlob(base, prevPath, cwd);
			if (oldContent && isDraftMarkdown(oldContent)) {
				targets.push(entry.path);
			}
		}
	}

	return targets;
}

function parseCliArgs(argv) {
	const options = {
		dryRun: false,
		includeDrafts: false,
		baseSha: (process.env.BASE_SHA || '').trim(),
		headSha: (process.env.HEAD_SHA || '').trim(),
		files: [],
	};

	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === '--dry-run') {
			options.dryRun = true;
		} else if (arg === '--include-drafts') {
			options.includeDrafts = true;
		} else if (arg === '--base' && argv[i + 1]) {
			options.baseSha = argv[i + 1].trim();
			i += 1;
		} else if (arg === '--head' && argv[i + 1]) {
			options.headSha = argv[i + 1].trim();
			i += 1;
		} else if (!arg.startsWith('-')) {
			options.files.push(arg);
		}
	}

	return options;
}

function main() {
	const options = parseCliArgs(process.argv.slice(2));
	const repoRoot = process.cwd();
	const now = new Date();

	let targetFiles = [];
	if (options.files.length > 0) {
		targetFiles = options.files;
	} else if (options.baseSha || options.headSha) {
		targetFiles = findNewlyPublishedFiles({
			baseSha: options.baseSha,
			headSha: options.headSha || 'HEAD',
			cwd: repoRoot,
		});
	} else {
		console.log(
			'[stamp-pubdate] Usage: npm run stamp:pubdate -- <post.md ...> [--dry-run] [--include-drafts]\n' +
				'                 or set BASE_SHA / HEAD_SHA (CI deploy mode).',
		);
		return;
	}

	if (targetFiles.length === 0) {
		console.log('[stamp-pubdate] No newly published blog posts detected; skipping.');
		return;
	}

	let stampedCount = 0;
	for (const relOrAbs of targetFiles) {
		const absPath = path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(repoRoot, relOrAbs);
		const displayPath = path.relative(repoRoot, absPath) || relOrAbs;

		if (!fs.existsSync(absPath)) {
			console.log(`[stamp-pubdate] Skip (missing): ${displayPath}`);
			continue;
		}

		const original = fs.readFileSync(absPath, 'utf8');
		const result = stampPubDateInMarkdown(original, now, {
			includeDrafts: options.includeDrafts,
		});

		if (!result.changed) {
			console.log(`[stamp-pubdate] Skip (${result.reason}): ${displayPath}`);
			continue;
		}

		if (options.dryRun) {
			console.log(
				`[stamp-pubdate] Dry-run: ${displayPath} (${result.before} -> ${result.after})`,
			);
		} else {
			fs.writeFileSync(absPath, result.content, 'utf8');
			console.log(
				`[stamp-pubdate] Stamped: ${displayPath} (${result.before} -> ${result.after})`,
			);
		}
		stampedCount += 1;
	}

	console.log(`[stamp-pubdate] Done. ${stampedCount} post(s) updated.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main();
}
