// The videos, who's logged in, and every change the admin can make.
import { createUpload } from '@mux/upchunk';
import { createClient } from '@supabase/supabase-js';
import { asset } from '$app/paths';

// This project's code
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.ts';
import {
	buildPractices,
	playableOnly,
	type Clip,
	type DrivePractice,
	type Practice,
	type SessionType,
	type VideoRow
} from './practices.ts';

// Connection to Supabase
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// What the admin fills in when adding a video
export interface NewVideo {
	title: string;
	notes: string | null;
	practice_date: string;
	session_type: SessionType;
	tags: string[];
}

// Holds the state that every page shares
class Library {
	// Login and loading state
	isAdmin = $state(false);
	status = $state<'loading' | 'ready' | 'error'>('loading');

	// The raw data from both sources
	#rows = $state.raw<VideoRow[]>([]);
	#drive = $state.raw<DrivePractice[]>([]);

	// The practices built from that data; visitors only see the playable ones
	#all = $derived(buildPractices(this.#rows, this.#drive));
	practices = $derived(this.isAdmin ? this.#all : playableOnly(this.#all));

	/** Starts following the login state. Returns a function that stops. */
	watchLogin() {
		// Update isAdmin on every login and logout
		const { data } = db.auth.onAuthStateChange((_event, session) => {
			this.isAdmin = !!session;
		});

		// Hand back a way to stop listening
		return () => data.subscription.unsubscribe();
	}

	async load() {
		// If one source fails, still show the other.
		const [rows, drive] = await Promise.allSettled([fetchRows(), fetchDrive()]);

		// Videos from the database
		if (rows.status === 'fulfilled') this.#rows = rows.value;
		else console.error(rows.reason);

		// Practices from Google Drive
		if (drive.status === 'fulfilled') this.#drive = drive.value;
		else console.error(drive.reason);

		// Only show an error if there is nothing to display
		this.status = this.#rows.length || this.#drive.length ? 'ready' : rows.status === 'rejected' ? 'error' : 'ready';
	}

	// Logs the admin in
	async login(email: string, password: string) {
		// Ask Supabase to check the email and password
		const { error } = await db.auth.signInWithPassword({ email, password });

		// Show a friendlier message for a wrong password
		if (error) {
			throw new Error(/invalid login credentials/i.test(error.message) ? 'Wrong email or password.' : error.message);
		}
	}

	// Logs the admin out
	async logout() {
		await db.auth.signOut();
	}

	// Sends a new video file to Mux
	async upload(file: File, video: NewVideo, onProgress: (percent: number) => void) {
		// Ask the server function for an upload address
		const { id, url } = await muxAdmin<{ id: string; url: string }>({ action: 'create-upload', video });

		// Send the file in pieces, reporting progress along the way
		try {
			// Wait until the upload succeeds or fails
			await new Promise<void>((resolve, reject) => {
				const upload = createUpload({ endpoint: url, file, chunkSize: 30_720 });
				upload.on('progress', (e) => onProgress(e.detail));
				upload.on('success', () => resolve());
				upload.on('error', (e) => reject(new Error(e.detail.message)));
			});
		} catch (err) {
			// Upload failed: remove the unfinished video
			await muxAdmin({ action: 'delete', id }).catch(console.error);
			throw err;
		}

		// Refresh the list so the new video appears
		await this.load();
	}

	/** Type and tags belong to the whole practice, so they're saved on all of its clips. */
	async updatePractice(practice: Practice, fields: { session_type: SessionType; tags: string[] }) {
		// Drive clips get a database row the first time they're edited.
		const missing = practice.clips.filter((c) => !c.row && c.driveId);

		// Create the missing rows
		if (missing.length) {
			// Save them with the new type and tags already filled in
			const { error } = await db.from('videos').upsert(
				missing.map((c) => ({
					title: c.name,
					practice_date: practice.date,
					drive_id: c.driveId,
					drive_folder_id: practice.driveFolderId,
					...fields
				})),
				{ onConflict: 'drive_id' }
			);
			if (error) throw new Error(error.message);
		}

		// Update the clips that already had a row
		const ids = practice.clips.flatMap((c) => (c.row ? [c.row.id] : []));
		if (ids.length) await updateRows(ids, fields);

		// Refresh the list
		await this.load();
	}

	// Saves the name, notes and date of one clip
	async updateClip(clip: Clip, fields: { title: string; notes: string | null; practice_date: string }) {
		if (clip.row) await updateRows([clip.row.id], fields);
		await this.load();
	}

	// Deletes one clip
	async deleteClip(clip: Clip) {
		// Clips without a database row can't be deleted
		if (!clip.row) return;

		// Mux videos are deleted from Mux as well
		if (clip.row.mux_status) {
			// The server function removes both the video and its row
			await muxAdmin({ action: 'delete', id: clip.row.id });
		} else {
			// YouTube videos only have their row removed
			const { data, error } = await db.from('videos').delete().eq('id', clip.row.id).select('id');
			if (error || !data.length) throw new Error(error?.message ?? 'The database did not allow the change.');
		}

		// Refresh the list
		await this.load();
	}
}

// The one copy used by the whole site
export const library = new Library();

// Gets every video from the database
async function fetchRows(): Promise<VideoRow[]> {
	const rows: VideoRow[] = [];

	// Supabase returns at most 1,000 rows at a time.
	for (;;) {
		// Get the next page
		const { data, error } = await db
			.from('videos')
			.select('*')
			.order('practice_date', { ascending: false })
			.order('id')
			.range(rows.length, rows.length + 999);
		if (error) throw error;

		// Keep it, and stop after the last page
		rows.push(...data);
		if (data.length < 1000) return rows;
	}
}

// Gets the list of Google Drive practices
async function fetchDrive(): Promise<DrivePractice[]> {
	const res = await fetch(asset('drive-practices.json'), { cache: 'no-cache' });
	if (!res.ok) throw new Error(`drive-practices.json: HTTP ${res.status}`);
	return res.json();
}

// Changes the given rows, and fails if the database refused
async function updateRows(ids: string[], fields: Partial<VideoRow>) {
	const { data, error } = await db.from('videos').update(fields).in('id', ids).select('id');
	if (error || !data.length) throw new Error(error?.message ?? 'The database did not allow the change.');
}

// Calls the mux-admin server function
async function muxAdmin<T>(body: object): Promise<T> {
	// The function checks for itself that the user is the admin
	const { data, error } = await db.functions.invoke('mux-admin', { body });

	// Show the function's own error message if it sent one
	if (error) {
		// The message is inside the response, if there is one
		const detail = await error.context?.json?.().catch(() => null);
		throw new Error(detail?.error ?? 'Could not reach the upload service.');
	}
	return data;
}
