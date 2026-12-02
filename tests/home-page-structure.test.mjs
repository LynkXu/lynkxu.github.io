import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');

test('homepage presents the cover sheet, intro, connect links, and latest posts', () => {
	assert.match(source, /const latestPosts = posts\.slice\(0, 8\);/);
	assert.match(source, /<h1 class="r-home-intro__title">你好，我是 Lynk。<\/h1>/);
	assert.match(source, /<HomeConnectLinks \/>/);
	assert.match(source, /<ol class="r-post-list">/);
	assert.match(source, /fetchpriority="high"/);
});
