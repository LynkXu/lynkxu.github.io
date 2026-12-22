import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const layout = readFileSync(new URL('../src/layouts/About.astro', import.meta.url), 'utf8');
const content = readFileSync(new URL('../src/content/page/about.mdx', import.meta.url), 'utf8');

test('about page keeps current editorial header, traits, and personal intro', () => {
	assert.match(layout, /<h1 id="about-title" class="cd-page-title">关于<\/h1>/);
	assert.match(layout, /const traits = \[/);
	assert.match(layout, /src="\/avatar-224\.webp"/);
	assert.match(content, /pageLayout: About/);
	assert.match(content, /### 关于这里/);
});

test('about page keeps contact, guestbook before extras, blog history, and sponsor details', () => {
	assert.match(layout, /href="mailto:xulinxiao@live\.com"/);
	assert.match(layout, /import SponsorAbout from ['"]\.\.\/components\/SponsorAbout\.astro['"]/);
	assert.match(layout, /const blogHistory = \[/);
	assert.match(layout, /购买 lynkxu\.com/);
	assert.match(layout, /<h2 id="about-more-title" class="cd-section-title cd-about__extras-title">附记<\/h2>/);
	assert.match(layout, /data-extra-trigger="history"[\s\S]*博客历史/);
	assert.match(layout, /data-extra-trigger="sponsor"[\s\S]*赞助/);
	assert.match(layout, /<SponsorAbout \/>/);
	assert.match(layout, /<ReadingShell title=\{title\} description=\{title\}>/);
	assert.match(layout, /<section class="cd-about__guestbook"[\s\S]*<Comments[\s\S]*<\/section>\s*<aside class="cd-about__extras"/);
});
