// @ts-check
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, sharpImageService } from 'astro/config';
import rehypeCodeBlocks from './src/plugins/rehype-code-blocks.mjs';
import rehypeLinkCard from './src/plugins/rehype-link-card.mjs';
import rehypeLocalImages from './src/plugins/rehype-local-images.mjs';
import rehypeSlashWbr from './src/plugins/rehype-slash-wbr.mjs';
import rehypeTables from './src/plugins/rehype-tables.mjs';

// Convert `<slug>.html/index.html` directories into standalone `<slug>.html` files
// so `.html` routes serve 200 OK directly without 301 trailing-slash redirects.
/** @returns {import('astro').AstroIntegration} */
function flattenHtmlRouteDirectories() {
	/** @param {string} directory */
	function walkAndFlatten(directory) {
		for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
			if (!entry.isDirectory()) continue;
			const fullPath = path.join(directory, entry.name);
			walkAndFlatten(fullPath);

			if (!entry.name.endsWith('.html')) continue;
			const indexFile = path.join(fullPath, 'index.html');
			if (!fs.existsSync(indexFile)) continue;
			if (fs.readdirSync(fullPath).length !== 1) continue;

			const tempFile = path.join(directory, `${entry.name}.__tmp__`);
			fs.renameSync(indexFile, tempFile);
			fs.rmdirSync(fullPath);
			fs.renameSync(tempFile, fullPath);
		}
	}

	return {
		name: 'flatten-html-route-directories',
		hooks: {
			'astro:build:done': ({ dir }) => {
				const outDir = fileURLToPath(dir);
				if (fs.existsSync(outDir)) {
					walkAndFlatten(outDir);
				}
			},
		},
	};
}

// https://astro.build/config
export default defineConfig({
	site: 'https://lynkxu.com',
	integrations: [
		mdx(),
		sitemap({
			filter: (page) => !page.endsWith('/404/'),
			serialize(item) {
				if (item.url.endsWith('.html/')) {
					item.url = item.url.slice(0, -1);
				}
				return item;
			},
		}),
		flattenHtmlRouteDirectories(),
	],
	devToolbar: {
		enabled: false,
	},
	compressHTML: true,

	image: {
		service: sharpImageService(),
	},

	markdown: {
		rehypePlugins: [rehypeLinkCard, rehypeLocalImages, rehypeCodeBlocks, rehypeTables, rehypeSlashWbr],
		shikiConfig: {
			themes: {
				light: 'github-light',
				dark: 'github-dark-dimmed',
			},
			wrap: false,
		},
	},
	vite: {
		plugins: [tailwindcss()],
		assetsInclude: ['**/*.HEIC', '**/*.heic'],
		build: {
			cssCodeSplit: true,
		},
	},
});
