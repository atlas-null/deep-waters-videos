<!-- Admin tools under the player: the selected clip's date and type, and deleting it. -->
<script lang="ts">
	// Helpers
	import type { Attachment } from 'svelte/attachments';
	import { confirmDate, mmddyy } from '#lib/dates.ts';
	import { library } from '#lib/library.svelte.ts';
	import { ANY, CHOICES, choiceFields, choiceOf, type Clip, type Practice } from '#lib/practices.ts';

	// Remounted by the parent whenever the practice or clip changes, so the starting values are enough.
	let { practice, clip, onmoved }: { practice: Practice; clip: Clip; onmoved: () => void } = $props();

	// The dropdown's value for a custom type
	const CUSTOM = 'Custom…';

	// The clip's saved type: one of the dropdown's choices, or custom text
	/* svelte-ignore state_referenced_locally */
	const saved = choiceOf(clip.row);
	const isListed = saved === ANY || (CHOICES as readonly string[]).includes(saved);

	// The form fields, filled in with what's saved now
	let choice = $state(isListed ? saved : CUSTOM);
	let custom = $state(isListed ? '' : saved);
	/* svelte-ignore state_referenced_locally */
	let date = $state(practice.date);

	// What gets saved as the type: the custom text when Custom is picked
	const type = $derived(choice === CUSTOM ? custom.trim() : choice);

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

	// Saves the clip's date and type
	function saveClip(e: SubmitEvent) {
		// Stop the browser from reloading the page
		e.preventDefault();

		// A new date can move the clip to another practice; check it isn't a typo
		if (date !== practice.date && !confirmDate(date, library.cutoff)) return;

		// What will be saved, and whether the clip ends up on another card (new date, or practice <-> open mat)
		const fields = { title: mmddyy(date), practice_date: date, ...choiceFields(type) };
		const moved = date !== practice.date || fields.session_type !== practice.type;

		// Save, then close if the clip moved
		save(async () => {
			await library.updateClip(clip, fields);
			if (moved) onmoved();
		});
	}

	// True while the delete confirmation is showing
	let confirming = $state(false);

	// Deletes the clip, once the admin has confirmed
	function remove() {
		confirming = false;
		save(() => library.deleteClip(clip));
	}

	// Opens the confirmation in the middle of the screen, over everything, with "Go back" (the safe choice) selected.
	// Escape closes only the confirmation; the video pop-up stays open.
	const openModal: Attachment<HTMLDialogElement> = (dialog) => {
		dialog.showModal();
		dialog.querySelector<HTMLElement>('.outline')?.focus();
	};
</script>

<section aria-label="Admin">
	<form onsubmit={saveClip} autocomplete="off">
		<label class="field">Date <input type="date" bind:value={date} required /></label>
		<label class="field">
			Type
			<select bind:value={choice} class={{ empty: choice === ANY }}>
				<option value={ANY}>Any</option>
				{#each [...CHOICES, CUSTOM] as option (option)}<option>{option}</option>{/each}
			</select>
		</label>

		<!-- Only for a custom type -->
		{#if choice === CUSTOM}
			<label class="field">Custom type <input bind:value={custom} maxlength="40" placeholder="Knee Cut" required /></label>
		{/if}

		<div class="actions">
			<button class="primary" disabled={busy || confirming}>Save</button>
			<button type="button" class="primary delete" disabled={busy || confirming} onclick={() => (confirming = true)}>Delete Video</button>
		</div>

		<!-- Asks before deleting, in a pop-up in the middle of the screen. Clicking outside it counts as Go back. -->
		{#if confirming}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (Escape closes it) -->
			<dialog
				class="confirm"
				role="alertdialog"
				aria-labelledby="confirm-title"
				aria-describedby="confirm-text"
				{@attach openModal}
				onclose={() => (confirming = false)}
				onclick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
			>
				<h3 id="confirm-title">Delete Video?</h3>
				<p id="confirm-text">This video will be removed permanently.</p>
				<div class="buttons">
					<button type="button" class="primary" onclick={remove}>Confirm</button>
					<button type="button" class="outline" onclick={() => (confirming = false)}>Go back</button>
				</div>
			</dialog>
		{/if}
	</form>
	<p class={['message', isError && 'error']} role="status">{message}</p>
</section>

<style>
	section {
		margin-top: 20px;
		padding-top: 4px;
		border-top: 1px solid var(--line);
	}
	form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 0 16px;
		align-items: start;
	}
	.actions {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.message {
		margin: 8px 0 0;
	}

	/* Save, Delete Video, Confirm and Go back are all the same size */
	button {
		width: 132px;
	}

	/* Delete Video: like Save, but red */
	.delete {
		background: #c62828;
	}
	.delete:hover {
		background: #a51f1f;
	}

	/* The confirmation: a small box in the middle of the screen, over a darkened page */
	.confirm {
		width: min(340px, calc(100% - 32px));
		margin: auto;
		padding: 20px;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--line);
		border-radius: 8px;
		text-align: center;
	}
	.confirm::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	.confirm h3 {
		font-size: 1.1rem;
	}
	.confirm p {
		margin: 6px 0 0;
		color: var(--muted);
	}
	.buttons {
		display: flex;
		justify-content: center;
		gap: 12px;
	}

	/* Go back: green outline, same size as Confirm */
	.outline {
		min-height: 44px;
		margin-top: 16px;
		padding: 10px 20px;
		background: none;
		border: 1px solid var(--brand);
		border-radius: var(--radius);
		color: var(--accent);
		font-weight: 700;
	}
	.outline:hover {
		background: color-mix(in srgb, var(--brand) 12%, transparent);
	}
</style>
