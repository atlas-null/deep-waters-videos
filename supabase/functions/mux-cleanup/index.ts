// Deletes videos older than 3 months from Mux. Supabase runs this once a day (see 3-rotation.sql).
// The database row stays, marked "expired", so the gym keeps a record of every practice.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Deletes one video from Mux. A video that's already gone counts as deleted.
async function deleteAsset(assetId: string) {
	const res = await fetch(`https://api.mux.com/video/v1/assets/${assetId}`, {
		method: 'DELETE',
		headers: { Authorization: `Basic ${btoa(`${Deno.env.get('MUX_TOKEN_ID')}:${Deno.env.get('MUX_TOKEN_SECRET')}`)}` }
	});
	if (!res.ok && res.status !== 404) throw new Error(`Mux ${res.status}: ${await res.text()}`);
}

// Runs on every request
Deno.serve(async (req) => {
	// Only the daily schedule knows the secret
	const secret = Deno.env.get('CLEANUP_SECRET');
	if (!secret || req.headers.get('x-cleanup-secret') !== secret) return new Response('Not allowed', { status: 401 });

	// Ask the database which videos are past the cutoff
	const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
	const { data: expired, error } = await db.rpc('expired_mux_videos').limit(100);
	if (error) {
		console.error(error);
		return new Response('Database error', { status: 500 });
	}

	// Delete them one by one; anything that fails is tried again tomorrow
	let removed = 0;
	for (const video of expired) {
		try {
			// Mux first, so a failure leaves the row pointing at the video
			await deleteAsset(video.mux_asset_id);

			// Then mark the row
			const saved = await db
				.from('videos')
				.update({ mux_status: 'expired', mux_asset_id: null, mux_playback_id: null, mux_upload_id: null })
				.eq('id', video.id);
			if (saved.error) throw new Error(saved.error.message);
			removed++;
		} catch (err) {
			console.error(video.id, err);
		}
	}

	// Report what happened in the function's log
	console.log(`Removed ${removed} of ${expired.length} expired videos from Mux.`);
	return Response.json({ removed, failed: expired.length - removed });
});
