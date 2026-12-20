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
		position: relative;
		isolation: isolate;
		padding: calc(env(safe-area-inset-top) + 14px) clamp(16px, 2vw, 32px) 14px;
		border-bottom: 1px solid var(--line);
	}

	/* A faint green glow filling the navbar: even across the middle, easing out near both sides and
	   towards the bottom. The many stops follow an ease-in-out curve so no bands show. */
	nav::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(
			to right,
			color-mix(in oklab, var(--glow) 0.0%, transparent) 0.00%,
			color-mix(in oklab, var(--glow) 2.0%, transparent) 3.00%,
			color-mix(in oklab, var(--glow) 7.4%, transparent) 6.00%,
			color-mix(in oklab, var(--glow) 15.6%, transparent) 9.00%,
			color-mix(in oklab, var(--glow) 25.9%, transparent) 12.00%,
			color-mix(in oklab, var(--glow) 37.6%, transparent) 15.00%,
			color-mix(in oklab, var(--glow) 50.0%, transparent) 18.00%,
			color-mix(in oklab, var(--glow) 62.4%, transparent) 21.00%,
			color-mix(in oklab, var(--glow) 74.1%, transparent) 24.00%,
			color-mix(in oklab, var(--glow) 84.4%, transparent) 27.00%,
			color-mix(in oklab, var(--glow) 92.6%, transparent) 30.00%,
			color-mix(in oklab, var(--glow) 98.0%, transparent) 33.00%,
			color-mix(in oklab, var(--glow) 100.0%, transparent) 36.00%,
			color-mix(in oklab, var(--glow) 100.0%, transparent) 64.00%,
			color-mix(in oklab, var(--glow) 98.0%, transparent) 67.00%,
			color-mix(in oklab, var(--glow) 92.6%, transparent) 70.00%,
			color-mix(in oklab, var(--glow) 84.4%, transparent) 73.00%,
			color-mix(in oklab, var(--glow) 74.1%, transparent) 76.00%,
			color-mix(in oklab, var(--glow) 62.4%, transparent) 79.00%,
			color-mix(in oklab, var(--glow) 50.0%, transparent) 82.00%,
			color-mix(in oklab, var(--glow) 37.6%, transparent) 85.00%,
			color-mix(in oklab, var(--glow) 25.9%, transparent) 88.00%,
			color-mix(in oklab, var(--glow) 15.6%, transparent) 91.00%,
			color-mix(in oklab, var(--glow) 7.4%, transparent) 94.00%,
			color-mix(in oklab, var(--glow) 2.0%, transparent) 97.00%,
			color-mix(in oklab, var(--glow) 0.0%, transparent) 100.00%
		);
		mask-image: linear-gradient(
			to bottom,
			rgb(0 0 0 / 1.000) 0.0%,
			rgb(0 0 0 / 0.984) 8.3%,
			rgb(0 0 0 / 0.941) 16.7%,
			rgb(0 0 0 / 0.875) 25.0%,
			rgb(0 0 0 / 0.793) 33.3%,
			rgb(0 0 0 / 0.699) 41.7%,
			rgb(0 0 0 / 0.600) 50.0%,
			rgb(0 0 0 / 0.501) 58.3%,
			rgb(0 0 0 / 0.407) 66.7%,
			rgb(0 0 0 / 0.325) 75.0%,
			rgb(0 0 0 / 0.259) 83.3%,
			rgb(0 0 0 / 0.216) 91.7%,
			rgb(0 0 0 / 0.200) 100.0%
		);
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
