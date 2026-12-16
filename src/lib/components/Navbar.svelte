<script lang="ts">
	// Logos and the day/night switch
	import { resolve } from '$app/paths';
	import emblem from '#lib/assets/logo-emblem.png';
	import wordmark from '#lib/assets/logo-wordmark.png';
	import ThemeToggle from './ThemeToggle.svelte';

	// The search text; pages that leave it out get no search bar
	let { search = $bindable() }: { search?: string } = $props();
</script>

<nav aria-label="Main">
	<a href={resolve('/')} aria-label="Deep Waters Grappling home">
		<img class="emblem" src={emblem} alt="" width="256" height="230" />
		<img class="wordmark" src={wordmark} alt="" width="900" height="162" />
	</a>
	{#if search !== undefined}
		<search>
			<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
				<circle cx="11" cy="11" r="7" />
				<path d="m20 20-4-4" />
			</svg>
			<input type="search" bind:value={search} placeholder="Search title, tag or date" aria-label="Search videos by title, tag or date" autocomplete="off" />
		</search>
	{/if}
	<div class="end"><ThemeToggle /></div>
</nav>

<style>
	nav {
		display: grid;
		/* Equal sides keep the search bar in the true center. */
		grid-template-columns: 1fr minmax(0, 520px) 1fr;
		align-items: center;
		gap: 16px;
		padding: calc(env(safe-area-inset-top) + 14px) clamp(16px, 2vw, 32px) 14px;
		border-bottom: 1px solid var(--line);
	}
	a {
		display: flex;
		align-items: center;
		gap: 12px;
		justify-self: start;
	}
	img {
		display: block;
		width: auto;
	}
	.emblem {
		height: 44px;
	}
	.wordmark {
		height: 32px;
	}
	.end {
		grid-column: 3;
		justify-self: end;
	}
	search {
		position: relative;
	}
	search svg {
		position: absolute;
		left: 14px;
		top: 13px;
		color: var(--muted);
		pointer-events: none; /* clicking the icon focuses the search bar */
	}
	input {
		width: 100%;
		height: 44px;
		padding: 0 14px 0 42px;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		font-size: 16px;
	}
	input::placeholder {
		color: var(--muted);
		opacity: 1;
	}
	@media (max-width: 900px) {
		.wordmark {
			display: none;
		}
	}
	@media (max-width: 600px) {
		nav {
			grid-template-columns: auto minmax(0, 1fr) auto;
			gap: 8px;
		}
	}
</style>
