import assert from 'node:assert/strict';
import { accessSync, constants, readFileSync } from 'node:fs';
import test from 'node:test';
import { extractDisplayDimensions, normalizeDimensions } from '../src/lib/image-dimensions.mjs';
import rehypeLocalImages from '../src/plugins/rehype-local-images.mjs';
import { extractRemoteImageUrls, findUncachedUrls } from '../scripts/fetch-image-dimensions.mjs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('image-dimensions helpers validate positive dimensions and honor EXIF rotation', () => {
	assert.deepEqual(normalizeDimensions('1200', 800), { width: 1200, height: 800 });
	assert.equal(normalizeDimensions(0, 800), null);
	assert.equal(normalizeDimensions(null, undefined), null);

	assert.deepEqual(extractDisplayDimensions({ width: 4032, height: 3024, orientation: 1 }), {
		width: 4032,
		height: 3024,
	});
	assert.deepEqual(extractDisplayDimensions({ width: 4032, height: 3024, orientation: 6 }), {
		width: 3024,
		height: 4032,
	});
});

test('rehype-local-images wraps markdown images with paper frames and injects cached remote dimensions', async () => {
	const tree = {
		type: 'root',
		children: [
			{
				type: 'element',
				tagName: 'p',
				properties: {},
				children: [
					{
						type: 'element',
						tagName: 'img',
						properties: { src: 'https://example.com/photo.jpg', alt: '示例图片' },
						children: [],
					},
				],
			},
			{
				type: 'element',
				tagName: 'p',
				properties: {},
				children: [
					{
						type: 'element',
						tagName: 'img',
						properties: { src: 'https://example.com/uncached.png', alt: '' },
						children: [],
					},
				],
			},
			{
				type: 'element',
				tagName: 'div',
				properties: { className: ['link-card', 'link-card--ready'] },
				children: [
					{
						type: 'element',
						tagName: 'img',
						properties: { src: 'https://example.com/card.png', alt: '' },
						children: [],
					},
				],
			},
		],
	};

	await rehypeLocalImages({
		remoteDimensions: {
			'https://example.com/photo.jpg': { width: 1600, height: 1000 },
		},
	})(tree);

	const cachedWrapper = tree.children[0].children[0];
	assert.equal(cachedWrapper.tagName, 'span');
	assert.deepEqual(cachedWrapper.properties.className, ['r-img-frame']);
	assert.equal(cachedWrapper.properties['data-img-state'], 'loading');
	assert.equal(cachedWrapper.properties.style, '--img-w: 1600px; aspect-ratio: 1600 / 1000;');
	assert.equal(cachedWrapper.children[0].properties.width, 1600);
	assert.equal(cachedWrapper.children[0].properties.height, 1000);
	assert.equal(cachedWrapper.children[0].properties.loading, 'lazy');
	assert.equal(cachedWrapper.children[0].properties.decoding, 'async');

	const fallbackWrapper = tree.children[1].children[0];
	assert.equal(fallbackWrapper.tagName, 'span');
	assert.deepEqual(fallbackWrapper.properties.className, ['r-img-frame', 'r-img-frame--fallback']);
	assert.equal(fallbackWrapper.properties.style, undefined);

	// LinkCard thumbnails must remain untouched
	assert.equal(tree.children[2].children[0].tagName, 'img');
});

test('rehype-local-images wraps raw HTML images, preserves img-grid, and lifts align-right onto the frame cleanly', async () => {
	const tree = {
		type: 'root',
		children: [
			{
				type: 'raw',
				value: '<img src="/avatar-224.webp" class="align-right" alt="头像" />',
			},
			{
				type: 'raw',
				value:
					'<div class="img-grid cols-2"><figure><img src="https://example.com/a.jpg" alt="" /></figure><figure><img src="https://example.com/b.jpg" alt="" /></figure></div>',
			},
		],
	};

	await rehypeLocalImages({
		remoteDimensions: {
			'https://example.com/a.jpg': { width: 1200, height: 900 },
		},
	})(tree);

	assert.equal(
		tree.children[0].value,
		'<span class="r-img-frame align-right" data-img-state="loading" style="--img-w: 224px; aspect-ratio: 224 / 224;"><img src="/avatar-224.webp" alt="头像" width="224" height="224" loading="lazy" decoding="async" /></span>',
	);
	assert.doesNotMatch(tree.children[0].value, /<img[^>]*align-right/);

	assert.match(
		tree.children[1].value,
		/<span class="r-img-frame" data-img-state="loading" style="--img-w: 1200px; aspect-ratio: 1200 \/ 900;"><img src="https:\/\/example\.com\/a\.jpg"/,
	);
	assert.match(
		tree.children[1].value,
		/<span class="r-img-frame r-img-frame--fallback" data-img-state="loading"><img src="https:\/\/example\.com\/b\.jpg"/,
	);
});

test('extractRemoteImageUrls collects both markdown and HTML remote images while ignoring code fences and local paths', () => {
	const sample = `
![alt](https://images.lynkxu.com/a.png)
![](https://pub-example.r2.dev/b.jpg "caption")
![local](/blog/local.jpg)
<img src="https://images.lynkxu.com/c.webp" alt="" />
\`\`\`md
![ignored](https://example.com/in-code.png)
\`\`\`
<!-- <img src="https://example.com/in-comment.png" /> -->
`;

	const urls = Array.from(extractRemoteImageUrls(sample)).sort();
	assert.deepEqual(urls, [
		'https://images.lynkxu.com/a.png',
		'https://images.lynkxu.com/c.webp',
		'https://pub-example.r2.dev/b.jpg',
	]);
});

test('article cover frame, bootstrap component, and markdown theme implement borderless loaded state and reduced-motion support', () => {
	const head = read('src/components/BaseHead.astro');
	const blogPost = read('src/layouts/BlogPost.astro');
	const shell = read('src/layouts/ReadingShell.astro');
	const bootstrap = read('src/components/ImageFrameBootstrap.astro');
	const markdownCss = read('src/styles/markdown-theme.css');

	assert.match(head, /js-img-frame/);
	assert.match(blogPost, /r-article__cover-frame"\s+data-img-state="loading"/);
	assert.match(shell, /import ImageFrameBootstrap from '\.\.\/components\/ImageFrameBootstrap\.astro'/);
	assert.match(shell, /<ImageFrameBootstrap \/>/);
	assert.match(bootstrap, /querySelectorAll\('\[data-img-state="loading"\]'\)/);
	assert.match(markdownCss, /data-img-state='loaded'/);
	assert.match(markdownCss, /data-img-state='instant'/);
	assert.match(markdownCss, /data-img-state='error'/);
	assert.match(markdownCss, /prefers-reduced-motion:\s*reduce/);
});

test('findUncachedUrls skips already-cached remote images unless refresh is requested', () => {
	const urls = new Set(['https://example.com/cached.jpg', 'https://example.com/new.png']);
	const cache = {
		'https://example.com/cached.jpg': { width: 1200, height: 800 },
	};

	assert.deepEqual(findUncachedUrls(urls, cache, false), ['https://example.com/new.png']);
	assert.deepEqual(findUncachedUrls(urls, cache, true), [
		'https://example.com/cached.jpg',
		'https://example.com/new.png',
	]);
});

test('pre-commit hook and CI workflow automate remote image dimension caching safely', () => {
	const hookUrl = new URL('../.githooks/pre-commit', import.meta.url);
	accessSync(hookUrl, constants.X_OK);
	const hook = read('.githooks/pre-commit');
	const pkg = read('package.json');
	const workflow = read('.github/workflows/astro.yml');

	assert.match(hook, /git diff --cached --name-only --diff-filter=ACMR -- src\/content\/blog src\/content\/page/);
	assert.match(hook, /fetch-image-dimensions\.mjs --staged --quiet-noop/);
	assert.match(hook, /git add src\/data\/image-dimensions\.json/);

	assert.match(pkg, /"prepare":\s*"[^"]*git config core\.hooksPath \.githooks/);

	assert.match(workflow, /-\s*"src\/data\/image-dimensions\.json"/);
	assert.match(workflow, /npm run sync:image-dimensions/);
	assert.match(workflow, /git add src\/data\/image-dimensions\.json/);
});
