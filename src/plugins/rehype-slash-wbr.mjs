// Insert <wbr> after "/" inside slash-joined tokens (e.g. "CSDN/博客园/SegmentFault/StackOverflow/GitHub")
// so browsers can wrap cleanly after "/" instead of pushing the entire chain to the next line.

const SKIP_TAGS = new Set(['a', 'code', 'kbd', 'pre', 'samp', 'script', 'style', 'textarea']);
const SLASH_BREAK_RE = /(\S\/)(?=\S)/g;

/**
 * @param {any} node
 */
function walk(node) {
	if (!node || !Array.isArray(node.children)) return;
	if (node.type === 'element' && SKIP_TAGS.has(node.tagName)) return;

	const nextChildren = [];
	let changed = false;

	for (const child of node.children) {
		if (child.type === 'text' && typeof child.value === 'string' && child.value.includes('/')) {
			// Avoid inserting breaks inside URL schemes like "https://"
			const value = child.value;
			SLASH_BREAK_RE.lastIndex = 0;
			let lastIndex = 0;
			let match;
			let localChanged = false;

			while ((match = SLASH_BREAK_RE.exec(value)) !== null) {
				const slashPos = match.index + match[1].length - 1;
				const prevChar = slashPos > 0 ? value[slashPos - 1] : '';
				const nextChar = value[slashPos + 1] || '';
				if (prevChar === ':' || prevChar === '/' || nextChar === '/') continue;

				const end = slashPos + 1;
				nextChildren.push({ type: 'text', value: value.slice(lastIndex, end) });
				nextChildren.push({ type: 'element', tagName: 'wbr', properties: {}, children: [] });
				lastIndex = end;
				localChanged = true;
			}

			if (localChanged) {
				if (lastIndex < value.length) {
					nextChildren.push({ type: 'text', value: value.slice(lastIndex) });
				}
				changed = true;
				continue;
			}
		}

		walk(child);
		nextChildren.push(child);
	}

	if (changed) {
		node.children = nextChildren;
	}
}

export default function rehypeSlashWbr() {
	return (tree) => {
		walk(tree);
	};
}
