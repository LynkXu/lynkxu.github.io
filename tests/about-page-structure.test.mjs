import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const layout = readFileSync(new URL('../src/layouts/About.astro', import.meta.url), 'utf8');
const content = readFileSync(new URL('../src/content/page/about.mdx', import.meta.url), 'utf8');

test('about page keeps current reading-card structure and personal intro', () => {
	assert.match(layout, /<h1 id="about-title" class=\{pageTitleClass\}>关于我<\/h1>/);
	assert.match(layout, /<AboutTraits variant="inline" \/>/);
	assert.match(layout, /src="\/avatar-224\.webp"/);
	assert.match(content, /pageLayout: About/);
	assert.match(content, /### 关于这里/);
	assert.match(content, /### 联系/);
});

test('about page keeps contact, blog history, sponsor details, and colophon', () => {
	assert.match(content, /\[Email\]\(mailto:xulinxiao@live\.com\)/);
	assert.match(layout, /import SponsorAbout from ['"]\.\.\/components\/SponsorAbout\.astro['"]/);
	assert.match(layout, /const blogHistory = \[/);
	assert.match(layout, /购买 lynkxu\.com/);
	assert.match(layout, /<h3 id="about-more-title" class=\{extrasTitleClass\}>附记<\/h3>/);
	assert.match(layout, /<summary class=\{historySummaryClass\}>博客历史<\/summary>/);
	assert.match(layout, /<summary class=\{sponsorSummaryClass\}>赞助<\/summary>/);
	assert.match(layout, /<SponsorAbout \/>/);
	assert.match(layout, /<ReadingShell title=\{title\} description=\{title\}>/);
	assert.match(layout, /<\/article>\s*<aside class=\{extrasClass\}/);
});
