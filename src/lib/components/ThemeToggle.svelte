<script lang="ts">
	import { onMount } from 'svelte';

	// True in day mode
	let light = $state(false);

	// Match the theme that app.html already applied
	onMount(() => {
		light = document.documentElement.dataset.theme === 'light';
	});

	// Switches between day and night
	function toggle() {
		// Change the colors
		light = !light;
		document.documentElement.dataset.theme = light ? 'light' : 'dark';

		// Remember the choice for next time
		try {
			localStorage.setItem('theme', light ? 'light' : 'dark');
		} catch {
			// Private browsing: the choice just isn't remembered.
		}
	}
</script>

<button type="button" onclick={toggle} aria-label={light ? 'Switch to night mode' : 'Switch to day mode'}>
	<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if light}
			<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
		{:else}
			<circle cx="12" cy="12" r="4" />
			<path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
		{/if}
	</svg>
</button>

<style>
	button {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		background: none;
		border: 0;
		border-radius: var(--radius);
	}
	button:hover {
		background: var(--surface-2);
	}
</style>
