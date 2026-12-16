<script lang="ts">
	// Helpers
	import { formatDate } from '#lib/dates.ts';
	import { thumbnail } from '#lib/media.ts';
	import { tagLabel, type Practice } from '#lib/practices.ts';

	// The practice to show, whether it's a list row, and what to do when clicked
	let { practice, list = false, onopen }: { practice: Practice; list?: boolean; onopen: () => void } = $props();

	// Clips still processing have no picture yet, so use the first one that does.
	const src = $derived(practice.clips.map((c) => thumbnail(c.source)).find(Boolean));

	// The text shown beside the date
	const tags = $derived(tagLabel(practice));

	// The address of a picture that failed to load, so it can be hidden
	let broken = $state<string | null>(null);
</script>

<button type="button" class={{ list }} onclick={onopen}>
	<span class="thumb">
		{#if src && src !== broken}
			<img {src} alt="" loading="lazy" decoding="async" onerror={() => (broken = src)} />
		{/if}
		{#if practice.clips.every((c) => c.source.kind === 'pending')}
			<span class="badge">Processing</span>
		{:else if practice.clips.length > 1}
			<span class="badge">{practice.clips.length} clips</span>
		{/if}
	</span>
	<span class="title">{practice.title}</span>
	{#if list}
		<span class="date">{formatDate(practice.date)}</span>
		<span class="tags">{tags}</span>
	{:else}
		<span class="date">{formatDate(practice.date)} | {tags}</span>
	{/if}
</button>

<style>
	button {
		display: block;
		width: 100%;
		min-width: 0;
		padding: 0 0 14px;
		background: none;
		border: 0;
		text-align: left;
	}
	button:focus-visible {
		outline-offset: 3px;
		border-radius: var(--radius);
	}
	.thumb {
		position: relative;
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--surface-2);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.25s ease;
	}
	button:hover img {
		transform: scale(1.03);
	}
	@media (prefers-reduced-motion: reduce) {
		img {
			transition: none;
		}
		button:hover img {
			transform: none;
		}
	}
	.badge {
		position: absolute;
		right: 8px;
		bottom: 8px;
		padding: 3px 8px;
		background: rgb(0 0 0 / 0.75);
		color: #fff;
		border-radius: 4px;
		font-size: 0.75rem;
		font-weight: 600;
	}
	.title,
	.date,
	.tags {
		display: block;
	}
	.title {
		margin-top: 10px;
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.date,
	.tags {
		margin-top: 2px;
		color: var(--muted);
		font-size: 0.85rem;
	}

	/* List view: video and title on the left, then the date and tags in their own columns. */
	.list {
		display: grid;
		grid-template-columns: 168px minmax(0, 1fr) 130px minmax(0, 220px);
		align-items: center;
		column-gap: 24px;
		padding: 12px 0;
	}
	.list:not(:first-child) {
		border-top: 1px solid var(--line);
	}
	.list .title,
	.list .date,
	.list .tags {
		margin: 0;
	}
	/* Too narrow for four columns: the date and tags go under the title. */
	@media (max-width: 700px) {
		.list {
			grid-template-columns: 136px minmax(0, 1fr);
			column-gap: 12px;
			row-gap: 2px;
		}
		.list .thumb {
			grid-row: 1 / 4;
		}
		.list .title {
			align-self: end;
		}
		.list .tags {
			align-self: start;
		}
	}
</style>
