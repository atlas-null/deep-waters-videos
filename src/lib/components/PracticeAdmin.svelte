<!-- Admin tools under the player: the practice's type and tags, and the selected clip. -->
<script lang="ts">
	// Helpers
	import { confirmDate } from '#lib/dates.ts';
	import { library } from '#lib/library.svelte.ts';
	import { parseTags, TYPES, type Clip, type Practice } from '#lib/practices.ts';

	// Remounted by the parent whenever the practice or clip changes, so the starting values are enough.
	let { practice, clip, onmoved }: { practice: Practice; clip: Clip; onmoved: () => void } = $props();

	// The form fields, filled in with what's saved now
	/* svelte-ignore state_referenced_locally */
	let type = $state(practice.type);
	/* svelte-ignore state_referenced_locally */
	let tags = $state(practice.ownTags.join(', '));
	/* svelte-ignore state_referenced_locally */
	let name = $state(clip.row?.title ?? clip.name);
	/* svelte-ignore state_referenced_locally */
	let date = $state(practice.date);
	/* svelte-ignore state_referenced_locally */
	let notes = $state(clip.notes ?? '');

	// Saving state and messages
	let busy = $state(false);
	let message = $state('');
	let isError = $state(false);

	// Runs a change and shows how it went
	async function save(change: () => Promise<void>) {
		// Lock the buttons while saving
		busy = true;
		isError = false;
		message = 'Saving…';

		// Make the change, or explain what went wrong
		try {
			await change();
			message = 'Saved.';
		} catch (err) {
			isError = true;
			message = `Couldn't save: ${err instanceof Error ? err.message : err}`;
		} finally {
			busy = false;
		}
	}

	// Saves the type and tags of the whole practice
	function savePractice(e: SubmitEvent) {
		// Stop the browser from reloading the page
		e.preventDefault();

		// A new type moves the videos to another practice, so this one closes
		const moved = type !== practice.type && !practice.driveFolderId;
		save(async () => {
			await library.updatePractice(practice, { session_type: type, tags: parseTags(tags) });
			if (moved) onmoved();
		});
	}

	// Saves the name, date and notes of one clip
	function saveClip(e: SubmitEvent) {
		// Stop the browser from reloading the page
		e.preventDefault();

		// A new date moves the clip to another practice; check it isn't a typo
		const moved = date !== practice.date;
		if (moved && !confirmDate(date)) return;

		// Save, then close if the clip moved
		save(async () => {
			await library.updateClip(clip, { title: name.trim() || clip.name, notes: notes.trim() || null, practice_date: date });
			if (moved) onmoved();
		});
	}

	// Deletes the clip after asking
	function remove() {
		// Say what will happen to the video, and stop if the admin cancels
		const fate = clip.row?.mux_status ? 'The video is deleted for good.' : 'The video stays on YouTube.';
		if (!confirm(`Delete the clip "${clip.name}"?\n\n${fate}`)) return;

		// Delete it
		save(() => library.deleteClip(clip));
	}
</script>

<section aria-label="Admin">
	<form onsubmit={savePractice}>
		<h3>Whole practice</h3>
		<label class="field">
			Type
			<select bind:value={type}>
				{#each Object.entries(TYPES) as [value, label] (value)}<option {value}>{label}</option>{/each}
			</select>
		</label>
		<label class="field">
			Tags, separated by commas
			<input bind:value={tags} placeholder="Knee Cut, Sparring" autocomplete="off" />
		</label>
		<button class="primary" disabled={busy}>Save practice</button>
	</form>

	{#if clip.row}
		<form onsubmit={saveClip}>
			<h3>This clip</h3>
			<label class="field">Name <input bind:value={name} maxlength="120" /></label>
			{#if !clip.driveId}
				<label class="field">Date <input type="date" bind:value={date} required /></label>
			{/if}
			<label class="field">Notes <textarea bind:value={notes} rows="2" maxlength="1000"></textarea></label>
			<button class="primary" disabled={busy}>Save clip</button>
			{#if !clip.driveId}
				<button type="button" class="text-btn danger" disabled={busy} onclick={remove}>Delete clip</button>
			{/if}
		</form>
	{/if}
	<p class={['message', isError && 'error']} role="status">{message}</p>
</section>

<style>
	section {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 24px;
		margin-top: 20px;
		padding-top: 20px;
		border-top: 1px solid var(--line);
	}
	.message {
		grid-column: 1 / -1;
		margin: 0;
	}
	.danger {
		margin-left: 16px;
	}
</style>
