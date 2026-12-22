import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/layouts/Shuoshuo.astro', import.meta.url), 'utf8');

test('shuoshuo identifies Mastodon as its source with a safe external profile link', () => {
	const header = source.match(/<header class="cd-page-header cd-memos__header">([\s\S]*?)<\/header>/)?.[1] || '';

	assert.match(header, /同步自 Mastodon/);
	assert.match(header, /href="https:\/\/mastodon\.social\/@lynkxu"/);
	assert.match(header, /target="_blank"/);
	assert.match(header, /rel="noopener noreferrer"/);
});
