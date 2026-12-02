import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import sharp from 'sharp';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('remaining avatar usage keeps compact WebP sources', async () => {
	const memos = read('src/layouts/Shuoshuo.astro');
	const about = read('src/layouts/About.astro');
	const mockupGenerator = read('docs/design-mockups/generate-designs.mjs');

	for (const [file, width] of [['public/avatar-112.webp', 112], ['public/avatar-224.webp', 224]]) {
		const url = new URL(`../${file}`, import.meta.url);
		assert.equal(existsSync(url), true, `${file} must exist`);
		const metadata = await sharp(fileURLToPath(url)).metadata();
		assert.equal(metadata.format, 'webp');
		assert.equal(metadata.width, width);
		assert.equal(metadata.height, width);
		assert.ok(statSync(url).size < 20 * 1024);
	}

	assert.match(memos, /class="r-memo-group__avatar"[\s\S]*src="\/avatar-112\.webp"/);
	assert.match(memos, /width="112"/);
	assert.match(memos, /height="112"/);
	assert.match(about, /src="\/avatar-224\.webp"/);

	assert.match(mockupGenerator, /imageData\(['"]public\/avatar-224\.webp['"]\)/);
	assert.doesNotMatch(memos + about + mockupGenerator, /(?:ava[234]|avatar|avatar-head-shoulders)\.png/);
	for (const file of [
		'public/ava2.png',
		'public/ava3.png',
		'public/ava4.png',
		'public/avatar.png',
		'public/avatar-head-shoulders.png',
		'public/favicon-square.png',
		'public/favicon-square-256.png',
		'public/logo/coros.ico',
	]) {
		assert.equal(existsSync(new URL(`../${file}`, import.meta.url)), false, `${file} should stay removed`);
	}
});

test('favicon is a compact 64px PNG', async () => {
	const file = new URL('../public/favicon-64.png', import.meta.url);
	assert.equal(existsSync(file), true, 'public/favicon-64.png must exist');
	const metadata = await sharp(fileURLToPath(file)).metadata();
	const head = read('src/components/BaseHead.astro');

	assert.equal(metadata.format, 'png');
	assert.equal(metadata.width, 64);
	assert.equal(metadata.height, 64);
	assert.ok(statSync(file).size < 20 * 1024);
	assert.match(head, /<link rel=['"]icon['"] type=['"]image\/png['"] href=['"]\/favicon-64\.png['"] sizes=['"]64x64['"] \/>/);
	assert.doesNotMatch(head, /favicon\.ico/);
	assert.equal(existsSync(new URL('../public/favicon.ico', import.meta.url)), false);
});

test('critical font preloads stay lightweight and exclude monolithic CJK or code faces', () => {
	const head = read('src/components/BaseHead.astro');
	assert.match(head, /href=['"]\/fonts\/Literata-latin-VF\.woff2['"]/);
	assert.match(head, /href=['"]\/fonts\/Onest-latin-VF\.woff2['"]/);
	assert.doesNotMatch(head, /preload[^>]*NotoSerifSC/);
	assert.doesNotMatch(head, /preload[^>]*Lilex/);
	assert.doesNotMatch(head, /preload[^>]*Caveat/);
});

test('RSS feed renders Markdown to HTML instead of dumping raw post.body', () => {
	const rss = read('src/pages/index.xml.js');
	assert.match(rss, /marked\.parse/);
	assert.doesNotMatch(rss, /content:\s*post\.body\b/);
});

test('SportsStyles uses compiled Astro style without broken inline :global selectors', () => {
	const sportsStyles = read('src/components/SportsStyles.astro');
	assert.doesNotMatch(sportsStyles, /<style\s+is:inline/);
	assert.match(sportsStyles, /:global\(\.empty-state\)\s*\{/);
});
