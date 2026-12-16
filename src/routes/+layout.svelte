<script lang="ts">
	// Styles and shared data
	import '../app.css';
	import { onMount } from 'svelte';
	import { library } from '#lib/library.svelte.ts';
	import type { LayoutProps } from './$types';

	// The page being shown
	let { children }: LayoutProps = $props();

	// Load the videos and follow the login state as soon as the site opens
	onMount(() => {
		library.load();
		return library.watchLogin();
	});
</script>

{@render children()}
