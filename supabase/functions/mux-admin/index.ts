// Admin actions that need the Mux secret: starting an upload and deleting a video.
//
// Database calls run as the logged-in user, so the table's "only the admin" rules decide who gets
// through. Nothing is sent to Mux until the database has accepted the change.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Lets the website call this function from the browser
const cors = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
	'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

// Sends an answer back to the website
const reply = (status: number, body: unknown) =>
	new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Sends a request to Mux
async function mux(method: string, path: string, body?: unknown) {
	// Make the request with the secret key
	const res = await fetch(`https://api.mux.com/video/v1${path}`, {
		method,
		headers: {
			Authorization: `Basic ${btoa(`${Deno.env.get('MUX_TOKEN_ID')}:${Deno.env.get('MUX_TOKEN_SECRET')}`)}`,
			'Content-Type': 'application/json'
		},
		body: body ? JSON.stringify(body) : undefined
	});

	// Handle missing videos, errors and empty answers
	if (res.status === 404 && method !== 'POST') return null; // already gone
	if (!res.ok) throw new Error(`Mux ${method} ${path}: ${res.status} ${await res.text()}`);
	return res.status === 204 ? null : (await res.json()).data;
}

// Runs on every request
Deno.serve(async (req) => {
	// Answer the browser's permission check, and only accept POST
	if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
	if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });

	// Connect to the database as the person making the request
	const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
		global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }
	});

	// Do what was asked
	try {
		// Read the request
		const { action, id, video } = await req.json();

		// Start a new upload
		if (action === 'create-upload') {
			// Add the video to the database; this fails for anyone but the admin
			const { data: row, error } = await db
				.from('videos')
				.insert({
					title: video.title,
					notes: video.notes,
					practice_date: video.practice_date,
					session_type: video.session_type,
					tags: video.tags,
					mux_status: 'waiting'
				})
				.select('id')
				.single();
			if (error) return reply(403, { error: error.message });

			// Ask Mux for an upload address
			try {
				const upload = await mux('POST', '/uploads', {
					cors_origin: req.headers.get('Origin') ?? '*',
					timeout: 86400, // a day, for long practices on slow connections
					new_asset_settings: {
						playback_policies: ['public'],
						video_quality: 'basic',
						passthrough: row.id
					}
				});

				// Save the upload's id, then send the address to the website
				const saved = await db.from('videos').update({ mux_upload_id: upload.id }).eq('id', row.id);
				if (saved.error) throw new Error(saved.error.message);
				return reply(200, { id: row.id, url: upload.url });
			} catch (err) {
				// Something went wrong: remove the unfinished video
				await db.from('videos').delete().eq('id', row.id);
				throw err;
			}
		}

		// Delete a video
		if (action === 'delete') {
			// A no-change update proves this user may edit the row before anything is deleted from Mux.
			const { data: row, error } = await db
				.from('videos')
				.update({ id })
				.eq('id', id)
				.select('mux_asset_id, mux_upload_id')
				.maybeSingle();
			if (error || !row) return reply(403, { error: error?.message ?? 'Not found, or not allowed.' });

			// Find the Mux video, even if processing hasn't started
			let assetId = row.mux_asset_id;
			if (!assetId && row.mux_upload_id) {
				// Ask Mux what became of the upload
				const upload = await mux('GET', `/uploads/${row.mux_upload_id}`);
				assetId = upload?.asset_id;
				if (!assetId && upload?.status === 'waiting') await mux('PUT', `/uploads/${row.mux_upload_id}/cancel`);
			}

			// Delete it from Mux
			if (assetId) await mux('DELETE', `/assets/${assetId}`);

			// Then delete it from the database
			const removed = await db.from('videos').delete().eq('id', id);
			if (removed.error) throw new Error(removed.error.message);
			return reply(200, { ok: true });
		}

		// Anything else is a mistake
		return reply(400, { error: 'Unknown action.' });
	} catch (err) {
		// Keep the details in the log and show a simple message
		console.error(err);
		return reply(502, { error: 'The video service had a problem. Try again in a minute.' });
	}
});
