<script lang="ts">
	// Styles and shared data
	import '../app.css';
	import { onMount } from 'svelte';
	import Waves from '#lib/components/Waves.svelte';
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

<!-- Waves along the bottom of the page that drift as it scrolls -->
<div class="backdrop"><Waves flow /></div>

{@render children()}

<style>
	/* The waves belong to the page, not the window: they sit at its very bottom and scroll with it */
	.backdrop {
		position: absolute;
		inset: auto 0 0;
		z-index: -1;
		pointer-events: none;
		height: clamp(160px, 38vh, 420px);
	}
</style>
