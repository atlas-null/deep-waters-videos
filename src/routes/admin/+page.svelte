<script lang="ts">
	// Components and helpers
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Navbar from '#lib/components/Navbar.svelte';
	import { confirmDate, mmddyy, MONTHS_KEPT, todayYMD } from '#lib/dates.ts';
	import { library } from '#lib/library.svelte.ts';
	import { ANY, CHOICES, choiceFields } from '#lib/practices.ts';

	// Login form
	let email = $state('');
	let password = $state('');

	// Upload form: the video, its date and its type
	let files = $state<FileList>();
	let date = $state('');

	// The type starts on Any (greyed out): left alone, the video gets no tag
	let choice = $state(ANY);

	// The chosen video's file name, shown on its button
	const file = $derived(files?.[0]);

	// Progress and messages
	let busy = $state(false);
	let progress = $state<number | null>(null);
	let message = $state('');
	let isError = $state(false);

	// Start with today's date
	onMount(() => {
		date = todayYMD();
	});

	// Shows a message under the form
	function say(text: string, error = false) {
		message = text;
		isError = error;
	}

	// Logs the admin in
	async function login(e: SubmitEvent) {
		// Stop the browser from reloading the page
		e.preventDefault();
		busy = true;
		say('Logging in…');

		// Check the email and password
		try {
			await library.login(email.trim(), password);
			password = '';
			say('');
		} catch (err) {
			say(err instanceof Error ? err.message : 'Login failed.', true);
		} finally {
			busy = false;
		}
	}

	// Uploads the chosen video
	async function upload(e: SubmitEvent) {
		// Stop the browser from reloading the page
		e.preventDefault();

		// Stop if there's no file, or the date was a mistake
		if (!file || !confirmDate(date, library.cutoff)) return;

		// Lock the form and show the progress bar
		busy = true;
		progress = 0;
		say('Uploading… keep this page open.');

		// Send the video, named after its date
		try {
			await library.upload(file, { title: mmddyy(date), practice_date: date, ...choiceFields(choice) }, (percent) => (progress = percent));

			// Tell the admin it worked
			say(`Uploaded ${mmddyy(date)} ${choice || 'Any'}. It shows on the site once Mux has processed it.`);

			// Keep the date and type, so the next clip of the same practice is quick to add
			files = new DataTransfer().files; // clears the chosen file
		} catch (err) {
			say(`Upload failed: ${err instanceof Error ? err.message : err}`, true);
		} finally {
			busy = false;
			progress = null;
		}
	}
</script>

<svelte:head><title>Admin · Deep Waters Grappling</title></svelte:head>
<svelte:window onbeforeunload={(e) => progress !== null && e.preventDefault()} />

<Navbar />

<main>
	{#if library.isAdmin}
		<div class="head">
			<h1>Add a video</h1>
			<button type="button" class="text-btn" disabled={busy} onclick={() => library.logout()}>Log out</button>
		</div>
		<form onsubmit={upload} autocomplete="off">
			<!-- A button that opens the file picker; the real file input is hidden inside it -->
			<label class={['choose', busy && 'disabled']}>
				<input type="file" accept="video/*" bind:files required disabled={busy} />
				<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M5 20h14" /></svg>
				<span>{file ? file.name : 'Choose video'}</span>
			</label>
			<label class="field">Date <input type="date" bind:value={date} required /></label>
			<label class="field">
				Type
				<select bind:value={choice} class={{ empty: choice === ANY }}>
					<option value={ANY}>Any</option>
					{#each CHOICES as option (option)}<option>{option}</option>{/each}
				</select>
			</label>
			<button class="primary" disabled={busy}>Upload</button>
			{#if progress !== null}<progress max="100" value={progress} aria-label="Upload progress"></progress>{/if}
		</form>
		<p class="hint">Videos are removed after {MONTHS_KEPT} months. To edit one, open it on the <a href={resolve('/')}>main page</a>.</p>
	{:else}
		<h1>Admin login</h1>
		<form onsubmit={login}>
			<label class="field">Email <input type="email" bind:value={email} autocomplete="username" required /></label>
			<label class="field">Password <input type="password" bind:value={password} autocomplete="current-password" required /></label>
			<button class="primary" disabled={busy}>Log in</button>
		</form>
	{/if}
	<p class={['message', isError && 'error']} role="status">{message}</p>
</main>

<style>
	main {
		max-width: 520px;
		margin: 0 auto;
		padding: 24px var(--gutter) 48px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	h1 {
		font-size: 1.5rem;
	}
	.hint {
		margin: 12px 0 0;
		color: var(--muted);
		font-size: 0.85rem;
	}
	.hint a {
		color: var(--accent);
	}
	/* The choose-video button, styled like the form's fields */
	.choose {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		margin-top: 16px;
		padding: 0 14px;
		background: var(--surface);
		border: 1px dashed var(--line);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.choose:hover {
		border-color: var(--brand);
	}
	.choose:has(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.choose.disabled {
		opacity: 0.6;
		cursor: default;
	}
	.choose span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.choose svg {
		flex: none;
		fill: none;
		stroke: var(--accent);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* Hidden, but still there for the keyboard and for the "required" check */
	.choose input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		pointer-events: none;
	}
	progress {
		display: block;
		width: 100%;
		margin-top: 16px;
		accent-color: var(--brand);
	}
</style>
