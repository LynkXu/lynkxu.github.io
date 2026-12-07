function getClasses(properties) {
	const raw = properties?.className ?? properties?.class;
	if (Array.isArray(raw)) return raw.map(String);
	if (typeof raw === 'string') return raw.split(/\s+/).filter(Boolean);
	return [];
}

/**
 * Wrap Markdown `<table>` elements in `.table-wrapper` at build time so wide
 * tables scroll horizontally without breaking `display: table; width: 100%`.
 */
export default function rehypeTables() {
	return function transform(tree) {
		function visit(node) {
			if (!node || !Array.isArray(node.children)) return;

			for (let i = 0; i < node.children.length; i += 1) {
				const child = node.children[i];
				if (child.type !== 'element') continue;

				const classes = getClasses(child.properties);
				if (child.tagName === 'div' && classes.includes('table-wrapper')) {
					continue;
				}

				if (child.tagName === 'table') {
					node.children[i] = {
						type: 'element',
						tagName: 'div',
						properties: { className: ['table-wrapper'] },
						children: [child],
					};
					continue;
				}

				visit(child);
			}
		}

		visit(tree);
	};
}
