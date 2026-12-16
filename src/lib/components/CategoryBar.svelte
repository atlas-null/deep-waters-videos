<!-- Second bar: categories on the left, sort order and list view on the right. -->
<script lang="ts">
	import SortMenu from './SortMenu.svelte';

	// The categories to show, and the choices shared with the page
	let {
		categories,
		total,
		selected = $bindable(),
		sort = $bindable(),
		list = $bindable()
	}: {
		categories: { tag: string; count: number }[];
		total: number;
		selected: string | null;
		sort: 'newest' | 'oldest';
		list: boolean;
	} = $props();
</script>

<div class="bar">
	<nav aria-label="Categories">
		<button type="button" aria-pressed={selected === null} onclick={() => (selected = null)}>
			<b>{total}</b> All
		</button>
		{#each categories as { tag, count } (tag)}
			<button type="button" aria-pressed={selected === tag} onclick={() => (selected = selected === tag ? null : tag)}>
				<b>{count}</b>
				{tag}
			</button>
		{/each}
	</nav>

	<div class="options">
		<SortMenu bind:value={sort} />
		<button type="button" class="view" aria-pressed={list} onclick={() => (list = !list)} aria-label="List view">
			<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></svg>
			List
		</button>
	</div>
</div>

<style>
	.bar {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		padding: 16px var(--page-gutter);
	}
	nav {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		gap: 8px;
		min-width: 0;
		min-height: 40px;
	}
	.options {
		display: flex;
		flex: none;
		gap: 8px;
	}
	button {
		flex: none;
		height: 40px;
		padding: 0 14px;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		font-size: 0.9rem;
		white-space: nowrap;
	}
	b {
		margin-right: 3px;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}
	button:hover {
		border-color: var(--brand);
	}
	button:focus-visible {
		outline-offset: -2px;
	}
	button[aria-pressed='true'] {
		background: var(--brand);
		border-color: var(--brand);
		color: #fff;
	}
	button[aria-pressed='true'] b {
		color: inherit;
	}
	.view {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	/* Phones: swipe the categories sideways, with the options on their own row. */
	@media (max-width: 700px) {
		.bar {
			flex-direction: column;
			gap: 10px;
			padding-block: 12px;
		}
		nav {
			flex: none;
			flex-wrap: nowrap;
			width: calc(100% + 2 * var(--page-gutter));
			margin: 0 calc(-1 * var(--page-gutter));
			padding: 0 var(--page-gutter);
			overflow-x: auto;
			scrollbar-width: none;
		}
		nav::-webkit-scrollbar {
			display: none;
		}
		.options {
			align-self: flex-end;
		}
	}
</style>
