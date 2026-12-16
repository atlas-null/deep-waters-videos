<script lang="ts">
	// Components and helpers
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Navbar from '#lib/components/Navbar.svelte';
	import { confirmDate, mmddyy, todayYMD } from '#lib/dates.ts';
	import { library } from '#lib/library.svelte.ts';
	import { defaultTypeFor, parseTags, TYPES, type SessionType } from '#lib/practices.ts';

	// Login form
	let email = $state('');
	let password = $state('');

	// Upload form
	let files = $state<FileList>();
	let date = $state('');
	let pickedType = $state<SessionType | null>(null);
	let name = $state('');
	let tags = $state('');
	let notes = $state('');

	// Fridays default to Open Mat until a type is picked by hand.
	const type = $derived(pickedType ?? defaultTypeFor(date));

	// Competitions and seminars are named after the event
	const named = $derived(type === 'event' || type === 'seminar');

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
		const file = files?.[0];
		if (!file || !confirmDate(date)) return;

		// Lock the form and show the progress bar
		busy = true;
		progress = 0;
		say('Uploading… keep this page open.');

		// Send the video with everything filled in on the form
		try {
			await library.upload(
				file,
				{
					title: name.trim() || mmddyy(date),
					notes: notes.trim() || null,
					practice_date: date,
					session_type: type,
					tags: parseTags(tags)
				},
				(percent) => (progress = percent)
			);

			// Tell the admin it worked
			say(`Uploaded to ${mmddyy(date)} ${TYPES[type]}. It appears on the site when Mux finishes processing it.`);

			// Keep the date, type and tags so the next clip of the same practice is quick to add.
			files = new DataTransfer().files; // clears the file picker
			name = notes = '';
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
			<label class="field">Video file <input type="file" accept="video/*" bind:files required disabled={busy} /></label>
			<label class="field">Date filmed <input type="date" bind:value={date} required /></label>
			<label class="field">
				Type
				<select bind:value={() => type, (t) => (pickedType = t)}>
					{#each Object.entries(TYPES) as [value, label] (value)}<option {value}>{label}</option>{/each}
				</select>
			</label>
			<label class="field">
				{named ? 'Event or clip name' : 'Clip name'} (optional)
				<input bind:value={name} maxlength="120" placeholder={named ? 'NAGA Orlando' : 'Advanced, All Levels, Round 1'} />
			</label>
			<label class="field">Tags, separated by commas (optional) <input bind:value={tags} placeholder="Knee Cut, Sparring" /></label>
			<label class="field">Notes (optional) <textarea bind:value={notes} rows="2" maxlength="1000" placeholder="What was covered"></textarea></label>
			<p class="hint">Videos with the same date and type are grouped into one practice.</p>
			<button class="primary" disabled={busy}>Upload video</button>
			{#if progress !== null}<progress max="100" value={progress} aria-label="Upload progress"></progress>{/if}
		</form>
		<p class="hint">To edit or delete a video, open it on the <a href={resolve('/')}>main page</a> while logged in.</p>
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
	progress {
		display: block;
		width: 100%;
		margin-top: 16px;
		accent-color: var(--brand);
	}
</style>
