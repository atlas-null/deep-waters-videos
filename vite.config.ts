// Build tools
import process from 'node:process';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// Build the site as plain files that GitHub Pages can serve
export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),

			// Empty on the custom domain; set by the deploy workflow if the site is ever served from a subfolder.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}` }
		})
	]
});
