// Copies the Google Drive practice clips into Mux, newest first.
//
//   npm run import-drive                        show what would be imported (changes nothing)
//   npm run import-drive -- --run --limit 5     import the next 5 clips
//   npm run import-drive -- --run               import everything that's left
//   npm run import-drive -- --run --month 2026-11
//   npm run import-drive -- --run --retry       also retry clips that failed before
//
// Mux downloads each file straight from Drive, so nothing passes through this computer.
// It's safe to stop and run again: clips already sent are skipped.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../src/lib/config.ts';
import { driveType } from '../src/lib/practices.ts';

// Read the options typed after the command
const { values: args } = parseArgs({
	options: {
		run: { type: 'boolean', default: false },
		retry: { type: 'boolean', default: false },
		limit: { type: 'string' },
		month: { type: 'string' }
	}
});

// Check that the options make sense
const limit = args.limit === undefined ? Infinity : Number(args.limit);
if (!(limit > 0)) fail('--limit must be a number above 0.');
if (args.month && !/^\d{4}-\d{2}$/.test(args.month)) fail('--month must look like 2026-11.');

// Reads a value from .env, or stops if it's missing
const env = (name) => process.env[name] || fail(`${name} is missing from .env (see .env.example).`);

// Prints a message and stops the script
function fail(message) {
	console.error(message);
	process.exit(1);
}

// Returns the data from a database call, or stops if it failed
function check({ data, error }) {
	if (error) fail(`Database: ${error.message}`);
	return data;
}

// The login details sent with every Mux request
const muxAuth = `Basic ${Buffer.from(`${env('MUX_TOKEN_ID')}:${env('MUX_TOKEN_SECRET')}`).toString('base64')}`;

// Sends a request to Mux
async function mux(method, path, body) {
	// Make the request
	const res = await fetch(`https://api.mux.com/video/v1${path}`, {
		method,
		headers: { Authorization: muxAuth, 'Content-Type': 'application/json' },
		body: body && JSON.stringify(body)
	});

	// Fail with Mux's own message, or return the result
	if (!res.ok) throw new Error(`Mux ${res.status}: ${await res.text()}`);
	return (await res.json()).data;
}

// Log in to the database as the admin
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
check(await db.auth.signInWithPassword({ email: env('ADMIN_EMAIL'), password: env('ADMIN_PASSWORD') }));

// ---------- What's left to do ----------
const practices = JSON.parse(await readFile(new URL('../static/drive-practices.json', import.meta.url), 'utf8'));

// Get the Drive clips already in the database, 1,000 at a time
const existing = new Map();
for (let from = 0; ; from += 1000) {
	// Get the next page
	const page = check(
		await db.from('videos').select('id, drive_id, mux_asset_id, mux_status').not('drive_id', 'is', null).order('id').range(from, from + 999)
	);

	// Save it by Drive file, and stop after the last page
	for (const r of page) existing.set(r.drive_id, r);
	if (page.length < 1000) break;
}

// List the clips that still need importing, newest first
const todo = practices
	.filter((p) => !args.month || p.practice_date.startsWith(args.month))
	.sort((a, b) => b.practice_date.localeCompare(a.practice_date))
	.flatMap((p) => p.clips.map((clip, i) => ({ practice: p, clip, name: `Clip ${i + 1}` })))
	.filter(({ clip }) => {
		// Skip clips already sent to Mux, unless retrying failed ones
		const row = existing.get(clip.id);
		return !row?.mux_status || (args.retry && row.mux_status === 'errored');
	})
	.slice(0, limit);

// Say how much there is to do
console.log(`${todo.length} clips to import.`);

// Without --run, only show the list and stop
if (!args.run) {
	// Show the first 20
	for (const t of todo.slice(0, 20)) console.log(`  ${t.practice.title} · ${t.name} (${t.clip.name})`);
	if (todo.length > 20) console.log(`  … and ${todo.length - 20} more`);
	console.log('Nothing was changed. Add --run to import.');
	process.exit(0);
}

// ---------- Send to Mux ----------
let problems = 0;

// Go through the clips one at a time
for (const [i, { practice, clip, name }] of todo.entries()) {
	// The clip's name in the messages, and its download address
	const label = `[${i + 1}/${todo.length}] ${practice.title} · ${name}`;
	const url = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(clip.id)}&export=download&confirm=t`;
	try {
		// When a file isn't shared, or has hit its daily download limit, Drive answers with a web page.
		const head = await fetch(url, { method: 'HEAD' });
		if (!head.ok || head.headers.get('content-type')?.startsWith('text/html')) {
			throw new Error('Drive would not serve the file (not shared, or over its daily limit). Try again tomorrow.');
		}

		// Add the clip to the database if it isn't there yet
		let row = existing.get(clip.id);
		if (!row) {
			row = check(
				await db
					.from('videos')
					.insert({
						title: name,
						practice_date: practice.practice_date,
						session_type: driveType(practice),
						drive_id: clip.id,
						drive_folder_id: practice.folder_id
					})
					.select('id')
					.single()
			);
		}

		// Tell Mux to copy the file from Drive
		const asset = await mux('POST', '/assets', {
			inputs: [{ url }],
			playback_policies: ['public'],
			video_quality: 'basic',
			passthrough: row.id
		});

		// Save the Mux video's id
		check(await db.from('videos').update({ mux_asset_id: asset.id, mux_playback_id: null, mux_status: 'processing' }).eq('id', row.id));
		console.log(`${label}: sent`);
	} catch (err) {
		problems++;
		console.error(`${label}: ${err.message}`);
	}
	await sleep(1100); // Mux allows about one new video per second
}

// ---------- Wait for processing ----------
// The webhook normally does this. Checking here as well means the import works without it.
console.log('Waiting for Mux to finish. You can stop with Ctrl+C: the webhook will mark the rest as ready.');

// Keep checking until nothing is processing
for (;;) {
	// Find the clips that aren't finished
	const busy = check(
		await db.from('videos').select('id, title, practice_date, mux_asset_id').eq('mux_status', 'processing').not('drive_id', 'is', null)
	);
	if (!busy.length) break;

	// Ask Mux about each one
	for (const row of busy) {
		try {
			// Get its current status
			const asset = await mux('GET', `/assets/${row.mux_asset_id}`);

			// Finished: save its playback id. Failed: say why
			if (asset.status === 'ready') {
				check(await db.from('videos').update({ mux_status: 'ready', mux_playback_id: asset.playback_ids[0].id }).eq('id', row.id));
			} else if (asset.status === 'errored') {
				problems++;
				check(await db.from('videos').update({ mux_status: 'errored' }).eq('id', row.id));
				console.error(`${row.practice_date} ${row.title}: ${asset.errors?.messages?.join(' ') ?? 'Mux could not process it'}`);
			}
		} catch (err) {
			console.error(err.message);
		}
		await sleep(250);
	}

	// Wait 20 seconds before checking again
	console.log(`${busy.length} were still processing at the last check…`);
	await sleep(20_000);
}

// Finish with a summary
console.log(problems ? `Done, with ${problems} problems (listed above).` : 'Done.');
process.exit(problems ? 1 : 0);
