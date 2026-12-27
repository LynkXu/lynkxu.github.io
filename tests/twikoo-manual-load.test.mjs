import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const commentsSource = readFileSync(new URL('../src/components/Comments.astro', import.meta.url), 'utf8');
const inlineScript = commentsSource.match(/<script is:inline[^>]*>\n([\s\S]*?)\n<\/script>/)?.[1];

assert.ok(inlineScript, 'Comments.astro inline Twikoo script should be extractable');

function createElementStub() {
	const listeners = new Map();
	return {
		dataset: {},
		hidden: false,
		innerHTML: '',
		textContent: '',
		disabled: false,
		onclick: null,
		attrs: new Map(),
		listeners,
		focus() {
			this.focused = true;
		},
		scrollIntoView() {},
		addEventListener(type, listener) {
			listeners.set(type, listener);
		},
		setAttribute(name, value) {
			this.attrs.set(name, String(value));
		},
		appendChild() {},
		remove() {
			this.removed = true;
		},
		querySelector(selector) {
			if (selector === '.twikoo-status__text') return this.statusTextEl || null;
			if (selector === '.r-comments-card__body') return this.bodyEl || null;
			if (selector === '[data-comments-toggle]') return this.toggleEl || null;
			if (selector === '[data-comments-count]') return this.countEl || null;
			if (selector === '.r-comments-card__toggle-label') return this.labelEl || null;
			return null;
		},
	};
}

function createStorage(initialEntries = []) {
	const store = new Map(initialEntries);
	return {
		getItem(key) {
			return store.has(key) ? store.get(key) : null;
		},
		setItem(key, value) {
			store.set(key, String(value));
		},
		removeItem(key) {
			store.delete(key);
		},
		has(key) {
			return store.has(key);
		},
	};
}

async function runCommentsScript({
	sessionEntries = [],
	comments = [],
	collapsible = false,
	controlled = false,
	initialCount = null,
	twikooPath = '/message',
	anchorId = 'message',
	fetchedCount = null,
	fetchedData = null,
	readyState = 'complete',
} = {}) {
	const initCalls = [];
	const countEvents = [];
	const fetchCalls = [];
	const windowListeners = new Map();
	const documentListeners = new Map();

	const shell = createElementStub();
	const surface = createElementStub();
	const statusEl = createElementStub();
	statusEl.statusTextEl = createElementStub();
	const retryBtn = createElementStub();
	const twikooEl = createElementStub();

	const card = createElementStub();
	card.dataset.open = 'false';
	const bodyEl = createElementStub();
	bodyEl.hidden = true;
	const toggleEl = createElementStub();
	const countEl = createElementStub();
	countEl.hidden = !(typeof initialCount === 'number' && initialCount > 0);
	const labelEl = createElementStub();
	toggleEl.labelEl = labelEl;
	card.bodyEl = bodyEl;
	card.toggleEl = toggleEl;
	card.countEl = countEl;

	const sessionStorage = createStorage(sessionEntries);
	const document = {
		readyState,
		body: {
			appendChild(script) {
				script.onload?.();
			},
		},
		addEventListener(type, listener) {
			documentListeners.set(type, listener);
		},
		createElement() {
			return createElementStub();
		},
		getElementById(id) {
			return {
				twikoo: twikooEl,
				'twikoo-status': statusEl,
				'twikoo-retry-btn': retryBtn,
				[anchorId]: card,
			}[id] || null;
		},
		querySelector(selector) {
			if (selector === '.r-comments-surface .twikoo-shell') return shell;
			if (selector === '.r-comments-surface') return surface;
			if (selector === '[data-comments-collapsible="true"]') return collapsible ? card : null;
			return null;
		},
		querySelectorAll(selector) {
			if (selector === '#twikoo .tk-comment') return comments;
			return [];
		},
	};
	const window = {
		document,
		location: {
			pathname: twikooPath,
			hash: '',
		},
		sessionStorage,
		twikoo: {
			init(options) {
				initCalls.push(options);
			},
		},
		addEventListener(type, listener) {
			windowListeners.set(type, listener);
		},
		dispatchEvent(event) {
			if (event.type === 'comments:count') {
				countEvents.push(event.detail.count);
			}
		},
		requestAnimationFrame(cb) {
			cb();
		},
		clearInterval() {},
		setInterval() {
			return 1;
		},
		setTimeout(callback) {
			callback();
			return 1;
		},
	};

	const fetch = async (url, options) => {
		fetchCalls.push({ url, options, body: options?.body ? JSON.parse(options.body) : null });
		const hasData = Array.isArray(fetchedData) || typeof fetchedCount === 'number';
		return {
			ok: hasData,
			json: async () => ({
				data: Array.isArray(fetchedData)
					? fetchedData
					: typeof fetchedCount === 'number'
						? [{ count: fetchedCount }]
						: [],
			}),
		};
	};

	class CustomEvent {
		constructor(type, init = {}) {
			this.type = type;
			this.detail = init.detail;
		}
	}

	const context = {
		console,
		document,
		window,
		sessionStorage,
		fetch,
		CustomEvent,
		HTMLElement: class HTMLElement {},
		MutationObserver: class MutationObserver {
			disconnect() {}
			observe() {}
		},
		setTimeout: window.setTimeout,
		twikooEnv: 'https://example.com/.netlify/functions/twikoo',
		twikooAuthors: ['lynkxu'],
		collapsible,
		controlled,
		initialCount,
		title: '留言',
		twikooPath,
		anchorId,
	};

	vm.runInNewContext(inlineScript, context);
	await new Promise((resolve) => setImmediate(resolve));

	return {
		initCalls,
		card,
		toggleEl,
		countEl,
		bodyEl,
		labelEl,
		windowListeners,
		documentListeners,
		countEvents,
		fetchCalls,
		sessionStorage,
	};
}

function createAuthorComment() {
	const badgeHost = {
		children: [],
		afterCalled: false,
		append(child) {
			this.children.push(child);
		},
		after() {
			this.afterCalled = true;
		},
		querySelector(selector) {
			return selector === '.tk-author-badge' ? this.children[0] || null : null;
		},
	};
	badgeHost.parentElement = badgeHost;
	const nick = { textContent: 'lynkxu', closest() { return badgeHost; } };
	return {
		badgeHost,
		querySelector(selector) {
			if (selector === '.tk-nick') return nick;
			if (selector === '.tk-meta') return {};
			return null;
		},
		classList: { add() {} },
	};
}

test('collapsible comments defer Twikoo initialization until toggled open', async () => {
	const { initCalls, card, toggleEl, bodyEl, labelEl } = await runCommentsScript({
		collapsible: true,
		twikooPath: '/message',
	});

	assert.equal(initCalls.length, 0);
	assert.equal(bodyEl.hidden, true);

	toggleEl.listeners.get('click')();
	await new Promise((resolve) => setImmediate(resolve));

	assert.equal(card.dataset.open, 'true');
	assert.equal(bodyEl.hidden, false);
	assert.equal(labelEl.textContent, '收起');
	assert.equal(initCalls.length, 1);
	assert.equal(initCalls[0].el, '#twikoo');
	assert.equal(initCalls[0].path, '/message');
});

test('controlled comments restore cached counts and initialize on comments:load', async () => {
	const { initCalls, windowListeners, countEvents } = await runCommentsScript({
		controlled: true,
		twikooPath: '/blog/demo.html',
		sessionEntries: [['twikoo:count:/blog/demo.html', '4']],
	});

	assert.equal(initCalls.length, 0);
	assert.deepEqual(countEvents, [4]);

	windowListeners.get('comments:load')();
	await new Promise((resolve) => setImmediate(resolve));

	assert.equal(initCalls.length, 1);
	assert.equal(initCalls[0].el, '#twikoo');
	assert.equal(initCalls[0].path, '/blog/demo.html');
});

test('author verification badge stays inside the author name', async () => {
	const comment = createAuthorComment();

	await runCommentsScript({ comments: [comment] });

	assert.equal(comment.badgeHost.children.length, 1);
	assert.equal(comment.badgeHost.afterCalled, false);
});

test('comment count requests only count top-level comments to match Twikoo DOM count', async () => {
	const { fetchCalls, countEvents } = await runCommentsScript({
		controlled: true,
		twikooPath: '/blog/demo.html',
		fetchedCount: 1,
	});

	assert.equal(fetchCalls.length, 1);
	assert.equal(fetchCalls[0].body.event, 'GET_COMMENTS_COUNT');
	assert.deepEqual(fetchCalls[0].body.urls, ['/blog/demo.html']);
	assert.equal(fetchCalls[0].body.includeReply, false);
	assert.deepEqual(countEvents, [1]);

	const twikooSource = readFileSync(new URL('../src/lib/twikoo.ts', import.meta.url), 'utf8');
	assert.match(twikooSource, /includeReply:\s*false/);
});

test('collapsible comments show top-level comment count while collapsed without initializing Twikoo', async () => {
	const { initCalls, fetchCalls, countEl, toggleEl, bodyEl, countEvents } = await runCommentsScript({
		collapsible: true,
		twikooPath: '/message',
		fetchedData: [
			{ url: '/message', count: 2 },
			{ url: '/message/', count: 4 },
		],
	});

	assert.equal(initCalls.length, 0);
	assert.equal(bodyEl.hidden, true);
	assert.equal(fetchCalls.length, 1);
	assert.equal(fetchCalls[0].body.event, 'GET_COMMENTS_COUNT');
	assert.deepEqual(fetchCalls[0].body.urls, ['/message', '/message/']);
	assert.equal(fetchCalls[0].body.includeReply, false);
	assert.deepEqual(countEvents, [6]);
	assert.equal(countEl.hidden, false);
	assert.equal(countEl.textContent, '6 条');
	assert.equal(toggleEl.attrs.get('aria-label'), '展开留言（6 条）');

	toggleEl.listeners.get('click')();
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(toggleEl.attrs.get('aria-label'), '收起留言');

	toggleEl.listeners.get('click')();
	assert.equal(toggleEl.attrs.get('aria-label'), '展开留言（6 条）');
});

test('collapsible comments hide count when top-level count is zero and About prefetches initialCount', async () => {
	const { countEl, toggleEl } = await runCommentsScript({
		collapsible: true,
		twikooPath: '/message',
		initialCount: 3,
		fetchedCount: 0,
	});

	assert.equal(countEl.hidden, true);
	assert.equal(countEl.textContent, '');
	assert.equal(toggleEl.attrs.get('aria-label'), '展开留言');

	const aboutLayout = readFileSync(new URL('../src/layouts/About.astro', import.meta.url), 'utf8');
	assert.match(aboutLayout, /fetchTwikooCommentCounts/);
	assert.match(aboutLayout, /initialCount=\{initialCommentCount\}/);
});

test('controlled comments register comments:load before DOMContentLoaded so early loads are never dropped', async () => {
	const { initCalls, windowListeners, documentListeners } = await runCommentsScript({
		controlled: true,
		twikooPath: '/blog/demo.html',
		readyState: 'loading',
	});

	assert.equal(typeof windowListeners.get('comments:load'), 'function');
	assert.equal(typeof documentListeners.get('DOMContentLoaded'), 'function');

	windowListeners.get('comments:load')();
	await new Promise((resolve) => setImmediate(resolve));

	assert.equal(initCalls.length, 1);
	assert.equal(initCalls[0].el, '#twikoo');
});

test('BlogPost comment toggle guards pointerenter to mouse and always dispatches load on open', () => {
	const blogPostSource = readFileSync(new URL('../src/layouts/BlogPost.astro', import.meta.url), 'utf8');
	assert.match(blogPostSource, /touch-action:\s*manipulation;/);
	assert.match(blogPostSource, /@media \(hover: hover\)/);
	assert.match(blogPostSource, /event\.pointerType === 'mouse'/);
	assert.doesNotMatch(blogPostSource, /toggleBtn\.addEventListener\('focus'/);
	assert.match(blogPostSource, /surface\.dataset\.loadRequested = 'true'/);
});
