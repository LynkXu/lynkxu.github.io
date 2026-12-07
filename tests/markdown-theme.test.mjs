import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import rehypeTables from '../src/plugins/rehype-tables.mjs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('rehype-tables wraps bare tables once and leaves already-wrapped tables untouched', () => {
	const tree = {
		type: 'root',
		children: [
			{ type: 'element', tagName: 'table', properties: {}, children: [] },
			{
				type: 'element',
				tagName: 'div',
				properties: { className: ['table-wrapper'] },
				children: [{ type: 'element', tagName: 'table', properties: {}, children: [] }],
			},
		],
	};

	rehypeTables()(tree);

	assert.equal(tree.children[0].tagName, 'div');
	assert.deepEqual(tree.children[0].properties.className, ['table-wrapper']);
	assert.equal(tree.children[0].children[0].tagName, 'table');
	assert.equal(tree.children[1].tagName, 'div');
	assert.equal(tree.children[1].children[0].tagName, 'table');
});

test('BlogPost excludes GFM footnote-label heading from TOC', () => {
	const blogPost = read('src/layouts/BlogPost.astro');
	assert.match(blogPost, /h\.slug\s*!==\s*['"]footnote-label['"]/);
});

test('markdown theme keeps italic synthesis, clear heading scale, full-width tables, and isolated prose styles', () => {
	const style = read('src/styles/style.scss');
	const theme = read('src/styles/markdown-theme.css');

	assert.match(style, /font-synthesis:\s*style;/);
	assert.match(style, /\.post-content:not\(\.md-theme\)\s+table/);
	assert.match(style, /code:not\(\.md-theme code\)/);

	assert.match(theme, /--md-inline-code-bg:/);
	assert.match(theme, /h4\s*\{\s*font-size:\s*1\.04rem\s*!important;/);
	assert.match(theme, /h5\s*\{\s*font-size:\s*0\.98rem\s*!important;/);
	assert.match(theme, /h6\s*\{[\s\S]*font-size:\s*0\.9rem\s*!important;/);
	assert.match(theme, /:is\(sub,\s*sup\)\s*\{[\s\S]*line-height:\s*0;/);
	assert.match(theme, /\.img-grid figure\s*\{\s*margin:\s*0\s*!important;\s*\}/);
	assert.match(theme, /table\s*\{\s*display:\s*table;\s*width:\s*100%;/);
	assert.match(theme, /table tbody tr:last-child td\s*\{\s*border-bottom:\s*0;\s*\}/);
	assert.match(theme, /\[data-footnote-ref\]/);
});
