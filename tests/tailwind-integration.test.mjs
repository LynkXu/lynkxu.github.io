import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const exists = (file) => existsSync(new URL(`../${file}`, import.meta.url));

function extractBlock(text, selector, { last = false } = {}) {
  const selectorStart = last ? text.lastIndexOf(selector) : text.indexOf(selector);
  if (selectorStart === -1) return '';

  const blockStart = text.indexOf('{', selectorStart);
  let depth = 0;
  for (let index = blockStart; index < text.length; index += 1) {
    if (text[index] === '{') depth += 1;
    if (text[index] === '}') depth -= 1;
    if (depth === 0) return text.slice(blockStart + 1, index);
  }
  return '';
}

test('Tailwind is integrated without the global preflight reset', () => {
  const tailwind = read('src/styles/tailwind.css');

  assert.match(tailwind, /@import\s+["']tailwindcss\/theme\.css["']/);
  assert.match(tailwind, /@import\s+["']tailwindcss\/utilities\.css["']/);
  assert.doesNotMatch(tailwind, /@import\s+["']tailwindcss\/preflight\.css["']/);
  assert.doesNotMatch(tailwind, /@import\s+["']tailwindcss["']/);
});

test('reading list patterns live in the Tailwind component layer', () => {
  const tailwind = read('src/styles/tailwind.css');
  const blogIndex = read('src/pages/blog/index.astro');
  const tagPage = read('src/pages/tags/[tag].astro');

  assert.match(tailwind, /@layer components\s*\{/);
  for (const selector of ['r-section', 'r-post-list', 'r-note-list', 'r-year-block', 'r-draft']) {
    assert.match(tailwind, new RegExp(`\\.${selector}(?![\\w-])`));
  }
  assert.doesNotMatch(blogIndex, /\.r-draft\s*\{/);
  assert.doesNotMatch(tagPage, /\.r-draft\s*\{/);
});

test('reading surface root typography is isolated from global body styles', () => {
  const tailwind = read('src/styles/tailwind.css');

  assert.match(tailwind, /body\.reading-surface\s*\{[\s\S]*font-family:\s*var\(--r-font-body\)\s*!important;/);
  assert.match(tailwind, /body\.reading-surface\s*\{[\s\S]*font-size:\s*var\(--r-text\)\s*!important;/);
  assert.match(tailwind, /body\.reading-surface\s*\{[\s\S]*line-height:\s*var\(--r-lh-body\)\s*!important;/);
  assert.match(tailwind, /body\.reading-surface\s*\{[\s\S]*-webkit-font-smoothing:\s*auto\s*!important;/);
});

test('reading surface dividers share a quiet hairline style', () => {
  const tailwind = read('src/styles/tailwind.css');

  assert.match(tailwind, /--r-divider:\s*rgba\(0,\s*0,\s*0,\s*0\.075\);/);
  assert.match(tailwind, /--r-divider:\s*rgba\(255,\s*255,\s*255,\s*0\.11\);/);
  assert.match(tailwind, /body\.reading-surface \.r-article__tail\s*\{[\s\S]*border-top:\s*0\s*!important;/);
});

test('archive year labels stay in the meta text scale', () => {
  const tailwind = read('src/styles/tailwind.css');
  const archive = read('src/pages/blog/index.astro');
  const componentRule = extractBlock(tailwind, '.r-year-block__label {');
  const surfaceRule = extractBlock(tailwind, 'body.reading-surface .r-year-block__label {', { last: true });

  assert.match(componentRule, /font-size:\s*var\(--r-text-xs\);/);
  assert.match(surfaceRule, /font-family:\s*var\(--r-font-ui\)\s*!important;/);
  assert.match(surfaceRule, /font-size:\s*var\(--r-text-xs\)\s*!important;/);
  assert.match(surfaceRule, /line-height:\s*1\.35\s*!important;/);
  assert.match(tailwind, /body\.reading-surface h2:not\(\.r-section__title\):not\(\.r-year-block__label\):not\(\.portal-surface--wide h2\),/);
  assert.doesNotMatch(componentRule + surfaceRule, /font-size:\s*0\.9rem/);
  assert.doesNotMatch(tailwind, /r-year-block__count/);
  assert.doesNotMatch(archive, /r-year-block__count/);
});

test('reading shell stays free of the retired reading.scss entry', () => {
  const shell = read('src/layouts/ReadingShell.astro');

  for (const token of ['shellClass', 'headerClass', 'brandClass', 'navClass', 'footerClass']) {
    assert.match(shell, new RegExp(`const ${token} =`));
  }
  assert.doesNotMatch(shell, /reading\.scss/);
  assert.equal(exists('src/styles/reading.scss'), false);
});

test('tag page chrome uses Tailwind utilities without duplicate CSS', () => {
  const tagsIndex = read('src/pages/tags/index.astro');
  const tagPage = read('src/pages/tags/[tag].astro');
  const tailwind = read('src/styles/tailwind.css');

  for (const token of ['tagCloudClass', 'tagLinkClass', 'tagCountClass']) {
    assert.match(tagsIndex, new RegExp(`const ${token} =`));
  }
  assert.match(tagPage, /const tagMetaLinkClass =/);
  assert.doesNotMatch(tagPage, /<style>/);
  for (const selector of ['r-tag-cloud', 'r-tag-cloud__count']) {
    assert.doesNotMatch(tailwind, new RegExp(`\\.${selector}(?![\\w-])`));
  }
});

test('sponsor and changelog components stay present and structured', () => {
  const sponsor = read('src/components/SponsorAbout.astro');
  const changelog = read('src/components/Changelog.astro');

  for (const token of ['sponsorRootClass', 'foldClass', 'summaryClass', 'cryptoItemClass', 'copyButtonClass']) {
    assert.match(sponsor, new RegExp(`const ${token} =`));
  }
  for (const token of ['changelogClass', 'summaryClass', 'labelClass', 'listClass']) {
    assert.match(changelog, new RegExp(`const ${token} =`));
  }
  assert.equal(exists('src/components/SponsorAbout.astro'), true);
  assert.equal(exists('src/components/sponsorConfig.ts'), true);
});
