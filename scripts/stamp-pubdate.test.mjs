import assert from 'node:assert/strict';
import test from 'node:test';
import {
	formatShanghaiTime,
	isBlogMarkdownPath,
	isDraftMarkdown,
	parseNameStatusZ,
	stampPubDateInMarkdown,
} from './stamp-pubdate.mjs';

test('formatShanghaiTime formats midnight as 00:xx:xx+08:00 (not 24:xx)', () => {
	// 2026-11-28T16:05:09Z === 2026-11-29T00:05:09+08:00
	const midnightBjt = new Date('2026-11-28T16:05:09.000Z');
	assert.equal(formatShanghaiTime(midnightBjt), '00:05:09+08:00');

	const morningBjt = new Date('2026-11-29T01:34:09.000Z');
	assert.equal(formatShanghaiTime(morningBjt), '09:34:09+08:00');
});

test('stampPubDateInMarkdown preserves original date and appends Beijing time', () => {
	const input = [
		'---',
		'slug: demo',
		'title: 测试文章',
		'pubDate: 2026-11-26',
		'tags:',
		'  - 随想',
		'---',
		'',
		'正文内容',
	].join('\n');

	const now = new Date('2026-11-29T01:34:09.000Z'); // 09:34:09+08:00
	const result = stampPubDateInMarkdown(input, now);

	assert.equal(result.changed, true);
	assert.equal(result.before, '2026-11-26');
	assert.equal(result.after, '2026-11-26T09:34:09+08:00');
	assert.match(result.content, /^pubDate: 2026-11-26T09:34:09\+08:00$/m);
	assert.ok(result.content.endsWith('\n正文内容'));
});

test('stampPubDateInMarkdown preserves quotes, inline comments, and CRLF', () => {
	const input =
		'---\r\ntitle: CRLF\r\npubDate: "2026-11-29" # comment\r\n---\r\nBody\r\n';
	const now = new Date('2026-11-29T01:34:09.000Z');
	const result = stampPubDateInMarkdown(input, now);

	assert.equal(result.changed, true);
	assert.equal(
		result.content,
		'---\r\ntitle: CRLF\r\npubDate: "2026-11-29T09:34:09+08:00" # comment\r\n---\r\nBody\r\n',
	);
});

test('stampPubDateInMarkdown skips drafts without removing draft field', () => {
	const input = [
		'---',
		'title: 草稿',
		'pubDate: 2026-11-29',
		'draft: true',
		'---',
		'',
		'草稿正文',
	].join('\n');

	const now = new Date('2026-11-29T01:34:09.000Z');
	const skipped = stampPubDateInMarkdown(input, now);
	assert.equal(skipped.changed, false);
	assert.equal(skipped.reason, 'draft');
	assert.equal(skipped.content, input);

	const forced = stampPubDateInMarkdown(input, now, { includeDrafts: true });
	assert.equal(forced.changed, true);
	assert.match(forced.content, /^draft: true$/m);
	assert.match(forced.content, /^pubDate: 2026-11-29T09:34:09\+08:00$/m);
});

test('stampPubDateInMarkdown skips posts that already have a timestamp', () => {
	const input = [
		'---',
		'title: 已带时间',
		'pubDate: 2026-11-29T08:00:00+08:00',
		'---',
		'',
		'正文',
	].join('\n');

	const result = stampPubDateInMarkdown(input, new Date('2026-11-29T05:00:00.000Z'));
	assert.equal(result.changed, false);
	assert.equal(result.reason, 'already-has-time');
	assert.equal(result.content, input);
});

test('isDraftMarkdown detects draft flag accurately', () => {
	assert.equal(isDraftMarkdown('---\ndraft: true\n---\n'), true);
	assert.equal(isDraftMarkdown('---\ndraft: "true"\n---\n'), true);
	assert.equal(isDraftMarkdown('---\ndraft: false\n---\n'), false);
	assert.equal(isDraftMarkdown('---\ntitle: hi\n---\ndraft: true\n'), false);
});

test('parseNameStatusZ parses added, modified, renamed, and filters non-blog files', () => {
	const raw = [
		'A',
		'src/content/blog/2026-11-29-demo/index.md',
		'R100',
		'src/content/blog/old/draft.md',
		'src/content/blog/new/post.md',
		'M',
		'src/content/blog/.obsidian/workspace.json',
		'M',
		'src/pages/index.astro',
		'',
	].join('\0');

	const parsed = parseNameStatusZ(raw);
	assert.deepEqual(parsed, [
		{ status: 'A', path: 'src/content/blog/2026-11-29-demo/index.md' },
		{
			status: 'R100',
			oldPath: 'src/content/blog/old/draft.md',
			path: 'src/content/blog/new/post.md',
		},
	]);
	assert.equal(isBlogMarkdownPath('src/content/blog/.obsidian/note.md'), false);
});
