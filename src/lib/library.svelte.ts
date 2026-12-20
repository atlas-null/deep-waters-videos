// The videos, who's logged in, and every change the admin can make.
import { createUpload } from '@mux/upchunk';
import { createClient } from '@supabase/supabase-js';

// This project's code
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.ts';
import { rotationCutoff } from './dates.ts';
import {
	buildPractices,
	inRotation,
	type Clip,
	type Practice,
	type SessionType,
	type VideoRow,
	withoutPending
} from './practices.ts';

// Connection to Supabase
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// What the admin fills in when adding a video
export interface NewVideo {
	title: string;
	practice_date: string;
	session_type: SessionType;
	tags: string[];
}

// Holds the state that every page shares
class Library {
	// Login and loading state
	isAdmin = $state(false);
	status = $state<'loading' | 'ready' | 'error'>('loading');

	// The raw data from the database
	#rows = $state.raw<VideoRow[]>([]);

	// The practices from the last 3 months; visitors don't see unfinished uploads
	#all = $derived(buildPractices(this.#rows));
	#recent = $derived(inRotation(this.#all));
	practices = $derived(this.isAdmin ? this.#recent : withoutPending(this.#recent));

	// The oldest date still shown
	cutoff = $derived(rotationCutoff(this.#all.map((p) => p.date)));

	/** Starts following the login state. Returns a function that stops. */
	watchLogin() {
		// Update isAdmin on every login and logout
		const { data } = db.auth.onAuthStateChange((_event, session) => {
			this.isAdmin = !!session;
		});

		// Hand back a way to stop listening
		return () => data.subscription.unsubscribe();
	}

	// Gets the latest videos from the database
	async load() {
		try {
			this.#rows = await fetchRows();
			this.status = 'ready';
		} catch (err) {
			// Keep showing the videos we already have, if any
			console.error(err);
			if (!this.#rows.length) this.status = 'error';
		}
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

	// Saves the date, type and tags of one clip
	async updateClip(clip: Clip, fields: { title: string; practice_date: string; session_type: SessionType; tags: string[] }) {
		await updateRows([clip.row.id], fields);
		await this.load();
	}

	// Deletes one clip
	async deleteClip(clip: Clip) {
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
