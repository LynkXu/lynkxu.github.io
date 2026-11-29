import fs from 'node:fs';
import path from 'node:path';

const EXPLICIT_TIME_CACHE = new Map<string, boolean>();
const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const PUBDATE_LINE_REGEX = /^[ \t]*pubDate[ \t]*:[ \t]*(.+?)[ \t]*$/m;
const TIME_PART_REGEX = /[T\s]\d{1,2}:\d{2}/;

export function hasExplicitPubDateTimeInMarkdown(markdown: string): boolean {
	const fmMatch = markdown.match(FRONTMATTER_REGEX);
	if (!fmMatch) return false;

	const pubDateMatch = fmMatch[1].match(PUBDATE_LINE_REGEX);
	if (!pubDateMatch) return false;

	let rawValue = pubDateMatch[1].trim();
	// Strip trailing YAML comments when value is unquoted.
	if (!rawValue.startsWith('"') && !rawValue.startsWith("'")) {
		rawValue = rawValue.replace(/\s+#.*$/, '').trim();
	}
	if (
		(rawValue.startsWith('"') && rawValue.endsWith('"')) ||
		(rawValue.startsWith("'") && rawValue.endsWith("'"))
	) {
		rawValue = rawValue.slice(1, -1).trim();
	}

	return TIME_PART_REGEX.test(rawValue);
}

export function hasExplicitPubDateTime(filePath?: string): boolean {
	if (!filePath) return false;
	const absPath = path.isAbsolute(filePath)
		? filePath
		: path.resolve(process.cwd(), filePath);

	if (EXPLICIT_TIME_CACHE.has(absPath)) {
		return EXPLICIT_TIME_CACHE.get(absPath)!;
	}

	try {
		const content = fs.readFileSync(absPath, 'utf8');
		const result = hasExplicitPubDateTimeInMarkdown(content);
		EXPLICIT_TIME_CACHE.set(absPath, result);
		return result;
	} catch {
		return false;
	}
}
