<script lang="ts">
	// Components and helpers
	import { resolve } from '$app/paths';
	import CategoryBar from '#lib/components/CategoryBar.svelte';
	import Navbar from '#lib/components/Navbar.svelte';
	import PracticeCard from '#lib/components/PracticeCard.svelte';
	import PracticeDialog from '#lib/components/PracticeDialog.svelte';
	import { library } from '#lib/library.svelte.ts';
	import { EMAIL, INSTAGRAM, WEBSITE } from '#lib/config.ts';
	import { MONTHS_KEPT } from '#lib/dates.ts';
	import { countTags, hasTag, searchPractices, type Practice } from '#lib/practices.ts';

	// What the visitor has picked
	let search = $state('');
	let category = $state<string | null>(null);
	let sort = $state<'newest' | 'oldest'>('newest');
	let list = $state(false);

	// The practice that's open in the player, and the width of the video area
	let openKey = $state<string | null>(null);
	let width = $state(0);

	// The tags bar, with counts
	const categories = $derived(countTags(library.practices));

	// Narrow the videos down by category, then by search, then put them in order
	const inCategory = $derived(
		category === null ? library.practices : library.practices.filter((p) => hasTag(p, category!))
	);
	const found = $derived(searchPractices(inCategory, search));
	const shown = $derived(sort === 'newest' ? found : found.toReversed());

	// The open practice itself
	const open = $derived(library.practices.find((p) => p.key === openKey));

	// "Latest" is exactly one full row, however many columns fit the screen.
	const columns = $derived(Math.max(2, Math.round(width / 340)));

	// True while there's text in the search bar
	const searching = $derived(search.trim() !== '');
</script>

<svelte:head>
	<title>Deep Waters Grappling</title>
	<meta name="description" content="Practice videos for Deep Waters Grappling" />
</svelte:head>

<header>
	<Navbar bind:search />
	<CategoryBar {categories} total={library.practices.length} bind:selected={category} bind:sort bind:list />
</header>

<main bind:clientWidth={width} style:--columns={columns}>
	<h1>Deep Waters Grappling practice videos</h1>
	{#if library.status === 'loading'}
		<p class="note">Loading videos…</p>
	{:else if library.status === 'error'}
		<p class="note">Couldn't load the videos. Check your connection and reload the page.</p>
	{:else if !shown.length}
		<p class="note">{searching ? `Nothing matches “${search.trim()}”${category ? ` in ${category}` : ''}.` : 'No videos yet.'}</p>
	{:else if searching}
		{@render section(`${shown.length} ${shown.length === 1 ? 'result' : 'results'}`, shown)}
	{:else if sort === 'oldest'}
		{@render section(category ?? 'All videos', shown)}
	{:else}
		{@render section(category ? `Latest ${category}` : 'Latest', shown.slice(0, columns))}
		{#if shown.length > columns}
			{@render section(category ? `More ${category}` : 'All videos', shown.slice(columns))}
		{/if}
	{/if}
</main>

<footer>
	<!-- The gym's socials -->
	<div class="socials">
		<a href={INSTAGRAM.url} target="_blank" rel="noopener">
			<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></svg>
			{INSTAGRAM.handle}
		</a>
		<a href={WEBSITE.url} target="_blank" rel="noopener">
			<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>
			{WEBSITE.name}
		</a>
		<a href="mailto:{EMAIL}">
			<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6.5 8.5-6.5" /></svg>
			{EMAIL}
		</a>
	</div>
	<p>Videos stay here for {MONTHS_KEPT} months.</p>
	<a class="admin" href={resolve('/admin')}>Admin</a>
</footer>

{#if open}
	<PracticeDialog practice={open} onclose={() => (openKey = null)} />
{/if}

{#snippet section(heading: string, practices: Practice[])}
	<section>
		<h2>{heading}</h2>
		<div class={['grid', list && 'list']}>
			{#each practices as practice (practice.key)}
				<PracticeCard {practice} {list} onopen={() => (openKey = practice.key)} />
			{/each}
		</div>
	</section>
{/snippet}

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 10;
		/* See-through, so the glow shows behind it; what scrolls under it is blurred */
		background: color-mix(in srgb, var(--bg) 72%, transparent);
		backdrop-filter: blur(14px);
		-webkit-backdrop-filter: blur(14px);
		border-bottom: 1px solid var(--line);
	}
	main {
		min-height: 80vh;
		margin: 0 var(--page-gutter);
	}
	h1 {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	section + section {
		margin-top: 10px;
		border-top: 1px solid var(--line);
	}
	h2 {
		padding: 24px 0 14px;
		font-size: 1.25rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: 14px;
		align-items: start;
	}
	.grid.list {
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
	}
	.note {
		margin: 0;
		padding: 72px 0;
		color: var(--muted);
		text-align: center;
	}
	footer {
		padding: 20px var(--gutter) calc(env(safe-area-inset-bottom) + 24px);
		color: var(--muted);
		font-size: 0.9rem;
		text-align: center;
	}
	footer p {
		margin: 0 0 4px;
	}

	/* Socials: small icons with their names, side by side */
	.socials {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 4px 24px;
		margin-bottom: 8px;
	}
	.socials a {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--text);
		text-decoration: none;
	}
	.socials a:hover {
		color: var(--accent);
	}
	.socials svg {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.admin {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 16px;
		color: inherit;
		text-decoration: none;
	}
</style>
