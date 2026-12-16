// Mux calls this when a video finishes processing. `passthrough` is the id of our `videos` row.
import { createClient } from 'npm:@supabase/supabase-js@2';

// Messages older than 5 minutes are refused
const TOLERANCE_SECONDS = 300;
const encoder = new TextEncoder();

// Header format: "t=<timestamp>,v1=<hex HMAC-SHA256 of `timestamp.body`>"
async function isFromMux(header: string | null, body: string): Promise<boolean> {
	// Split the header into its parts
	const secret = Deno.env.get('MUX_WEBHOOK_SECRET');
	const parts = new Map((header ?? '').split(',').map((p) => p.trim().split('=', 2) as [string, string]));
	const timestamp = parts.get('t');
	const signature = parts.get('v1');

	// Refuse the message if anything is missing or badly formed
	if (!secret || !timestamp || !signature || !/^([0-9a-f]{2})+$/i.test(signature)) return false;

	// Refuse old messages, so a copied one can't be sent again later
	const age = Math.abs(Date.now() / 1000 - Number(timestamp));
	if (!(age <= TOLERANCE_SECONDS)) return false;

	// Work out the expected signature and compare
	const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
	const bytes = Uint8Array.from(signature.match(/../g)!, (h) => parseInt(h, 16));
	return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(`${timestamp}.${body}`));
}

// Runs on every message
Deno.serve(async (req) => {
	// Refuse anything that isn't really from Mux
	const body = await req.text();
	if (!(await isFromMux(req.headers.get('mux-signature'), body))) return new Response('Bad signature', { status: 401 });

	// Read the message, and ignore videos that aren't from this site
	const { type, data } = JSON.parse(body);
	const rowId = data?.passthrough;
	if (!/^[0-9a-f-]{36}$/i.test(rowId ?? '')) return new Response('Ignored');

	// Connect to the database, with a shortcut for updating this video
	const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
	const update = (fields: Record<string, unknown>) => db.from('videos').update(fields).eq('id', rowId);

	// Save the video's new status
	let result: { error: unknown } | undefined;
	if (type === 'video.asset.ready') {
		result = await update({ mux_status: 'ready', mux_asset_id: data.id, mux_playback_id: data.playback_ids?.[0]?.id });
	} else if (type === 'video.asset.errored') {
		result = await update({ mux_status: 'errored', mux_asset_id: data.id });
	} else if (type === 'video.asset.created') {
		// Events can arrive out of order, so never step back from "ready".
		result = await update({ mux_status: 'processing', mux_asset_id: data.id }).in('mux_status', ['waiting', 'processing']);
	}

	// Report database problems
	if (result?.error) {
		console.error(result.error);
		return new Response('Database error', { status: 500 }); // Mux will try again
	}

	// Tell Mux the message was received
	return new Response('OK');
});
