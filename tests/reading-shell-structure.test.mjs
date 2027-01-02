import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(
	new URL('../src/layouts/ReadingShell.astro', import.meta.url),
	'utf8',
);

test('reading shell exposes the current primary navigation', () => {
	for (const [href, label] of [
		['/blog', '归档'],
		['/shuoshuo', '碎语'],
		['/about', '关于'],
	]) {
		assert.match(source, new RegExp(`\{ href: '${href}', label: '${label}' \}`));
	}

	assert.match(source, /SHOW_WORKS_NAV \? \[\{ href: '\/works', label: '项目' \}\] : \[\]/);
	assert.match(source, /<nav class="cd-nav" aria-label="主导航">/);
	assert.match(source, /<nav class="reading-shell__nav" aria-label="主导航">/);
});

test('brand links home and navigation marks nested routes active', () => {
	assert.match(source, /<a href="\/" class="cd-sidebar__title" aria-label=\{`\$\{SITE_TITLE\} 首页`\}>/);
	assert.match(source, /<a href="\/" class="reading-shell__brand" aria-label=\{`\$\{SITE_TITLE\} 首页`\}>/);
	assert.match(source, /function normalizePath\(path: string\)/);
	assert.match(source, /return current === target \|\| current\.startsWith\(`\$\{target\}\/`\);/);
	assert.match(source, /active: isActive\(item\.href\)/);
});

test('header remains responsive and keeps accessible utility controls', () => {
	assert.match(source, /@media \(max-width: 640px\)/);
	assert.match(source, /id="reader-toggle"[\s\S]*aria-label=\{immersiveEnabled \? '切换沉浸阅读模式' : '仅文章页支持沉浸阅读'\}/);
	assert.match(source, /id="search-fab"[\s\S]*aria-label="搜索文章"/);
	assert.match(source, /id="theme-toggle-fab"[\s\S]*aria-label="切换深色模式"/);
});

test('reading measure and footer links preserve the current shell contract', () => {
	const portal = readFileSync(
		new URL('../src/styles/portal.css', import.meta.url),
		'utf8',
	);
	// The frame adds an inset around the existing measure; it must not widen article copy.
	assert.match(portal, /--portal-content-width:\s*var\(--r-measure\);/);
	assert.match(portal, /calc\(var\(--portal-content-width\) \+ var\(--portal-inset\) \* 2\)/);
	assert.match(source, /<main class="reading-shell__main min-w-0 flex-1">/);
	for (const [href, label] of [
		['/photography', '摄影'],
		['/media', '书影音'],
		['/travel', '旅行'],
		['/sports', '运动'],
		['/tools', '工具'],
		['/index.xml', 'RSS'],
	]) {
		assert.match(source, new RegExp(`\{ href: '${href}', label: '${label}' \}`));
	}
	assert.match(source, /aria-label="专题与订阅"/);
});

test('the shared reading measure keeps Chinese copy comfortably narrow', () => {
	const styles = readFileSync(
		new URL('../src/styles/style.scss', import.meta.url),
		'utf8',
	);

	assert.match(styles, /--site-reading-width:\s*60ch;/);
});

test('reading pages use self-hosted chunked LXGW Neo ZhiSong face', () => {
	const head = readFileSync(
		new URL('../src/components/BaseHead.astro', import.meta.url),
		'utf8',
	);
	const styles = readFileSync(
		new URL('../src/styles/tailwind.css', import.meta.url),
		'utf8',
	);
	const fontCss = new URL(
		'../public/fonts/lxgw-neo-zhisong/result.css',
		import.meta.url,
	);

	assert.equal(existsSync(fontCss), true, 'The self-hosted LXGW Neo ZhiSong stylesheet is missing');
	assert.ok(statSync(fontCss).size > 0, 'The LXGW Neo ZhiSong stylesheet must not be empty');
	assert.doesNotMatch(head, /family=Noto\+Serif\+SC/);
	assert.match(head, /href=['"]\/fonts\/lxgw-neo-zhisong\/result\.css['"]/);
	assert.match(styles, /--r-font-body:\s*"LXGW Neo ZhiSong Screen"/);
	assert.doesNotMatch(styles, /Source Han Serif CN Web/);
});

test('article copy preserves the reading weight token and defaults to immersive mode', () => {
	const styles = readFileSync(
		new URL('../src/styles/tailwind.css', import.meta.url),
		'utf8',
	);
	const blogPost = readFileSync(
		new URL('../src/layouts/BlogPost.astro', import.meta.url),
		'utf8',
	);

	assert.match(
		styles,
		/\.r-prose,[\s\S]*?font-weight:\s*var\(--weight-reading,\s*400\)\s*!important;/,
	);
	assert.match(blogPost, /defaultImmersive=\{true\}/);
});
