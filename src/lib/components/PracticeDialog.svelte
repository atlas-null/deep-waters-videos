<script lang="ts">
	// Components and helpers
	import type { Attachment } from 'svelte/attachments';
	import { formatDate } from '#lib/dates.ts';
	import { library } from '#lib/library.svelte.ts';
	import { externalUrl } from '#lib/media.ts';
	import type { Practice } from '#lib/practices.ts';
	import PracticeAdmin from './PracticeAdmin.svelte';
	import VideoPlayer from './VideoPlayer.svelte';

	// The practice to show, and what to do when it closes
	let { practice, onclose }: { practice: Practice; onclose: () => void } = $props();

	// The clip being watched (the first one until another is picked), and its outside link
	let selected = $state<string | null>(null);
	const clip = $derived(practice.clips.find((c) => c.key === selected) ?? practice.clips[0]);
	const external = $derived(externalUrl(clip.source));

	// Opens the popup and stops the page behind it from scrolling
	const open: Attachment<HTMLDialogElement> = (dialog) => {
		dialog.showModal();
		document.documentElement.style.overflow = 'hidden';
		return () => (document.documentElement.style.overflow = '');
	};
</script>

<!-- Clicking the backdrop counts as clicking the dialog itself. Esc closes it from the keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog {@attach open} {onclose} onclick={(e) => e.target === e.currentTarget && e.currentTarget.close()} aria-labelledby="practice-title">
	<div class="inner">
		<header>
			<div>
				<h2 id="practice-title">{practice.title}</h2>
				<p>{formatDate(practice.date)}</p>
			</div>
			<form method="dialog">
				<button class="close" aria-label="Close">
					<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
				</button>
			</form>
		</header>

		{#key clip.key + clip.source.kind}
			<div class="player"><VideoPlayer source={clip.source} title="{practice.title}, {clip.name}" /></div>
		{/key}

		<div class="details">
			{#if practice.clips.length > 1}
				<div class="clips" role="group" aria-label="Clips">
					{#each practice.clips as c (c.key)}
						<button type="button" aria-pressed={c === clip} onclick={() => (selected = c.key)}>{c.name}</button>
					{/each}
				</div>
			{/if}
			{#if clip.notes}<p class="notes">{clip.notes}</p>{/if}
			<p class="tags">{practice.tags.join(' · ')}</p>
			{#if external}
				<a class="text-btn" href={external} target="_blank" rel="noopener">
					{clip.source.kind === 'drive' ? "Won't play? Open it in Google Drive" : 'Open in YouTube'}
				</a>
			{/if}
			{#if library.isAdmin}
				{#key `${practice.key}/${clip.key}/${clip.row?.id}`}
					<PracticeAdmin {practice} {clip} onmoved={onclose} />
				{/key}
			{/if}
		</div>
	</div>
</dialog>

<style>
	dialog {
		width: min(1100px, 100%);
		max-width: 100%;
		max-height: 100dvh;
		margin: auto;
		padding: 0;
		background: var(--surface);
		color: var(--text);
		border: 0;
		border-radius: 8px;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.75);
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 14px 12px 12px var(--gutter);
	}
	h2 {
		font-size: 1.3rem;
	}
	header p,
	.tags,
	.notes {
		margin: 3px 0 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.notes {
		margin-bottom: 10px;
		color: var(--text);
		white-space: pre-wrap;
	}
	.close {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		background: none;
		border: 0;
		border-radius: var(--radius);
	}
	.close:hover {
		background: var(--surface-2);
	}
	.player {
		margin: 0 var(--gutter);
		overflow: hidden;
		border-radius: var(--radius);
	}
	.details {
		padding: 14px var(--gutter) calc(env(safe-area-inset-bottom) + 16px);
	}
	.clips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 12px;
	}
	.clips button {
		min-height: 40px;
		padding: 0 14px;
		background: var(--surface-2);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		font-size: 0.9rem;
	}
	.clips button[aria-pressed='true'] {
		background: var(--brand);
		border-color: var(--brand);
		color: #fff;
	}
	.text-btn {
		display: inline-flex;
		align-items: center;
	}
	@media (max-width: 700px) {
		dialog {
			margin-bottom: 0;
			border-radius: 8px 8px 0 0;
		}
	}
</style>
