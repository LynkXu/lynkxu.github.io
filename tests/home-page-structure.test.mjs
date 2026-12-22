import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');

test('homepage presents the intro, connect links, and latest posts', () => {
	assert.match(source, /const latestPosts = posts\.slice\(0, 8\)/);
	assert.match(source, /你好，我是 Lynk。/);
	assert.match(source, /<HomeConnectLinks \/>/);
	assert.match(source, /<div class="cd-list">/);
	assert.match(source, /fetchpriority="high"/);
});
