function getClasses(properties) {
	const raw = properties?.className ?? properties?.class;
	if (Array.isArray(raw)) return raw.map(String);
	if (typeof raw === 'string') return raw.split(/\s+/).filter(Boolean);
	return [];
}

function resolveLang(preNode) {
	const direct = preNode.properties?.dataLanguage ?? preNode.properties?.['data-language'];
	if (typeof direct === 'string' && direct.trim()) {
		const normalized = direct.trim();
		return normalized === 'plaintext' || normalized === 'text' ? '' : normalized;
	}
	const codeChild = (preNode.children || []).find(
		(child) => child.type === 'element' && child.tagName === 'code',
	);
	if (!codeChild) return '';
	const langClass = getClasses(codeChild.properties).find((cls) => cls.startsWith('language-'));
	if (!langClass) return '';
	const lang = langClass.slice('language-'.length).trim();
	return lang === 'plaintext' || lang === 'text' ? '' : lang;
}

function createCopyIconHast() {
	return {
		type: 'element',
		tagName: 'svg',
		properties: {
			xmlns: 'http://www.w3.org/2000/svg',
			width: '14',
			height: '14',
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		},
		children: [
			{
				type: 'element',
				tagName: 'rect',
				properties: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' },
				children: [],
			},
			{
				type: 'element',
				tagName: 'path',
				properties: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' },
				children: [],
			},
		],
	};
}

/**
 * Wrap `<pre>` blocks in `.code-wrapper` + `.code-header` at build time so
 * articles render with zero client-side DOM wrapping or layout shift (CLS).
 */
export default function rehypeCodeBlocks() {
	return function transform(tree) {
		function visit(node) {
			if (!node || !Array.isArray(node.children)) return;

			for (let i = 0; i < node.children.length; i += 1) {
				const child = node.children[i];
				if (child.type !== 'element') continue;

				const classes = getClasses(child.properties);
				if (child.tagName === 'div' && classes.includes('code-wrapper')) {
					continue;
				}

				if (child.tagName === 'pre') {
					const preClasses = Array.from(new Set([...classes, 'code-block-added']));
					child.properties = { ...(child.properties || {}), className: preClasses };

					const lang = resolveLang(child);
					const headerChildren = [];
					if (lang) {
						headerChildren.push({
							type: 'element',
							tagName: 'span',
							properties: { className: ['code-lang'] },
							children: [{ type: 'text', value: lang }],
						});
					}
					headerChildren.push({
						type: 'element',
						tagName: 'button',
						properties: {
							type: 'button',
							className: ['copy-btn'],
							'aria-label': '复制代码',
						},
						children: [createCopyIconHast()],
					});

					node.children[i] = {
						type: 'element',
						tagName: 'div',
						properties: { className: ['code-wrapper'] },
						children: [
							{
								type: 'element',
								tagName: 'div',
								properties: { className: ['code-header'] },
								children: headerChildren,
							},
							child,
						],
					};
					continue;
				}

				visit(child);
			}
		}

		visit(tree);
	};
}
