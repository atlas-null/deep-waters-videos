// Turns database rows and the Google Drive list into the practices shown on the site.
// Plain functions only, so the tests and the import script can use them too.
import { mmddyy, toLocalDate } from './dates.ts';

// The kinds of session, with the names shown on the site
export const TYPES = {
	practice: 'Practice',
	openmat: 'Open Mat',
	event: 'Competition',
	seminar: 'Seminar'
} as const;
export type SessionType = keyof typeof TYPES;

/** One row of the Supabase `videos` table. The Mux columns are missing until the migration has been run. */
export interface VideoRow {
	id: string;
	title: string;
	notes: string | null;
	practice_date: string;
	created_at: string;
	session_type?: SessionType | null;
	tags?: string[] | null;
	youtube_id: string | null;
	drive_id?: string | null;
	drive_folder_id?: string | null;
	mux_playback_id?: string | null;
	mux_status?: 'waiting' | 'processing' | 'ready' | 'errored' | null;
}

/** One entry of static/drive-practices.json. */
export interface DrivePractice {
	title: string;
	practice_date: string;
	folder_id: string;
	notes?: string | null;
	clips: { id: string; name: string }[];
}

// Where a clip plays from
export type ClipSource =
	| { kind: 'mux'; id: string }
	| { kind: 'youtube'; id: string }
	| { kind: 'drive'; id: string }
	| { kind: 'pending'; failed: boolean };

// One video inside a practice
export interface Clip {
	key: string;
	name: string;
	notes: string | null;
	source: ClipSource;
	driveId: string | null;
	/** The database row behind this clip. Drive clips have none until they are tagged or imported. */
	row: VideoRow | null;
}

// One card on the site: a practice and all of its clips
export interface Practice {
	key: string;
	title: string;
	date: string;
	type: SessionType;
	/** Tags the admin typed in. */
	ownTags: string[];
	/** Everything the practice can be filtered by: type, clip names that are categories, and ownTags. */
	tags: string[];
	driveFolderId: string | null;
	clips: Clip[];
	addedAt: string;
}

// Clip names that double as categories.
const CLIP_CATEGORIES = ['Advanced', 'All Levels', 'Beginners', 'Gi', 'No Gi', 'MMA', 'Sparring', 'Wrestling'];

// True if the date is a Friday
const isFriday = (ymd: string) => toLocalDate(ymd).getDay() === 5;

/** Fridays are open mat at the gym. */
export const defaultTypeFor = (ymd: string): SessionType => (ymd && isFriday(ymd) ? 'openmat' : 'practice');

/** "11/30/26 Advanced" -> "Advanced" */
export const stripDate = (title: string) =>
	title.replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*[-–—:]?\s*/, '').trim();

// Works out the session type of a Drive folder from its name
export function driveType(p: Pick<DrivePractice, 'title' | 'practice_date'>): SessionType {
	if (/open mat/i.test(p.title)) return 'openmat';
	if (/seminar/i.test(p.title)) return 'seminar';
	if (/practice/i.test(p.title)) return defaultTypeFor(p.practice_date);
	return 'event';
}

/** Splits "knee cut, Sparring" into tidy tags: trimmed, no repeats, at most 40 characters each. */
export function parseTags(input: string): string[] {
	return uniqueTags(input.split(',').map((t) => t.trim().replace(/\s+/g, ' ').slice(0, 40)));
}

// Removes empty and repeated tags, ignoring upper and lower case
function uniqueTags(tags: string[]): string[] {
	// Keep the first spelling of each tag
	const seen = new Map<string, string>();
	for (const t of tags) if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);

	// Back to a plain list
	return [...seen.values()];
}

// Returns the matching category for a clip name, e.g. "Gi????" -> "Gi"
function clipCategory(name: string): string | null {
	// Keep only letters and single spaces
	const plain = name.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

	// Compare with the known categories
	return CLIP_CATEGORIES.find((c) => c.toLowerCase() === plain) ?? null;
}

/** Mux when it's ready, otherwise wherever the clip lived before. */
function sourceOf(row: VideoRow | null, driveId: string | null): ClipSource {
	if (row?.mux_status === 'ready' && row.mux_playback_id) return { kind: 'mux', id: row.mux_playback_id };
	if (row?.youtube_id) return { kind: 'youtube', id: row.youtube_id };
	if (driveId) return { kind: 'drive', id: driveId };
	return { kind: 'pending', failed: row?.mux_status === 'errored' };
}

/**
 * The tags shown beside the date. Leaves out tags the title already says, like "Practice" on
 * "12/14/26 Practice". "Any" only fills the space when nothing is left: it isn't a real tag.
 */
export const tagLabel = (p: Practice) =>
	p.tags.filter((t) => !p.title.toLowerCase().includes(t.toLowerCase())).join(', ') || 'Any';

// Adds the tags and the date added to a practice
function finish(p: Omit<Practice, 'ownTags' | 'tags' | 'addedAt'>): Practice {
	// The database rows behind the clips
	const rows = p.clips.flatMap((c) => (c.row ? [c.row] : []));

	// Tags typed by the admin, and tags taken from clip names
	const ownTags = uniqueTags(rows.flatMap((r) => r.tags ?? []));
	const fromClips = p.clips.flatMap((c) => clipCategory(c.name) ?? []);

	// Put it all together
	return {
		...p,
		ownTags,
		tags: uniqueTags([TYPES[p.type], ...fromClips, ...ownTags]),
		addedAt: rows.reduce((latest, r) => (r.created_at > latest ? r.created_at : latest), '')
	};
}

/** Builds the practice list, newest first. */
export function buildPractices(rows: VideoRow[], drive: DrivePractice[]): Practice[] {
	// Look up database rows by their Drive file, and remember which ones get used
	const byDriveId = new Map(rows.flatMap((r) => (r.drive_id ? [[r.drive_id, r] as const] : [])));
	const used = new Set<string>();
	const practices: Practice[] = [];

	// Google Drive folders: each folder is one practice
	for (const d of drive) {
		// Match every clip with its database row, if it has one
		const clips = d.clips.map((c, i): Clip => {
			const row = byDriveId.get(c.id) ?? null;
			if (row) used.add(row.id);
			return {
				key: c.id,
				name: row?.title || `Clip ${i + 1}`,
				notes: row?.notes ?? null,
				source: sourceOf(row, c.id),
				driveId: c.id,
				row
			};
		});

		// Add the finished practice
		practices.push(
			finish({
				key: `drive-${d.folder_id}`,
				title: d.title,
				date: d.practice_date,
				type: clips.find((c) => c.row?.session_type)?.row?.session_type ?? driveType(d),
				driveFolderId: d.folder_id,
				clips
			})
		);
	}

	// Everything else: videos with the same date and type are one practice.
	const groups = new Map<string, VideoRow[]>();
	const oldestFirst = rows
		.filter((r) => !used.has(r.id))
		.sort((a, b) => a.created_at.localeCompare(b.created_at));

	// Sort each row into the group for its date and type
	for (const r of oldestFirst) {
		const key = `${r.practice_date}|${r.session_type ?? defaultTypeFor(r.practice_date)}`;
		groups.set(key, [...(groups.get(key) ?? []), r]);
	}

	// Turn every group into a practice
	for (const [key, group] of groups) {
		// The group's key holds its date and type
		const [date, type] = key.split('|') as [string, SessionType];

		// Competitions and seminars are named after their first clip, e.g. "11/28/26 NAGA Orlando".
		const named = type === 'event' || type === 'seminar' ? stripDate(group[0].title) : '';

		// Add the finished practice
		practices.push(
			finish({
				key: `day-${key}`,
				title: `${mmddyy(date)} ${named || TYPES[type]}`,
				date,
				type,
				driveFolderId: null,
				clips: group.map((row, i) => ({
					key: row.id,
					name: stripDate(row.title) || `Clip ${i + 1}`,
					notes: row.notes,
					source: sourceOf(row, row.drive_id ?? null),
					driveId: row.drive_id ?? null,
					row
				}))
			})
		);
	}

	// Newest first; on the same day, the most recently added first
	return practices.sort((a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt));
}

/** Visitors don't see clips that are still uploading or processing. */
export function playableOnly(practices: Practice[]): Practice[] {
	// Drop unfinished clips, then drop practices with nothing left
	return practices
		.map((p) => ({ ...p, clips: p.clips.filter((c) => c.source.kind !== 'pending') }))
		.filter((p) => p.clips.length);
}

/** Every tag with the number of practices it covers, biggest first. */
export function countTags(practices: Practice[]): { tag: string; count: number }[] {
	// Count each tag, ignoring upper and lower case
	const counts = new Map<string, { tag: string; count: number }>();

	// Go through every tag of every practice
	for (const p of practices) {
		// Add one to this tag's count
		for (const tag of p.tags) {
			const entry = counts.get(tag.toLowerCase()) ?? { tag, count: 0 };
			entry.count++;
			counts.set(tag.toLowerCase(), entry);
		}
	}

	// Biggest first, then alphabetical
	return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

// True if the practice has this tag, ignoring upper and lower case
export const hasTag = (p: Practice, tag: string) => p.tags.some((t) => t.toLowerCase() === tag.toLowerCase());

// Splits text into lowercase words
const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Understands 11/24, 11/24/26, 11/2026 and 2026-11-24. Null if the text isn't a date. */
function dateMatcher(token: string): ((ymd: string) => boolean) | null {
	// Try both ways of writing a date
	const iso = token.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
	const us = token.match(/^(\d{1,2})\/(?:(\d{4})|(\d{1,2})(?:\/(\d{2}|\d{4}))?)?\/?$/);
	if (!iso && !us) return null;

	// Pick the parts out of whichever one matched
	const year = iso ? iso[1] : (us![2] ?? us![4]);
	const month = iso ? iso[2] : us![1];
	const day = iso ? iso[3] : us![3];

	// The check itself: parts that weren't typed always match
	return (ymd) => {
		const [y, m, d] = ymd.split('-').map(Number);
		return (
			m === Number(month) &&
			(!day || d === Number(day)) &&
			(!year || (year.length === 2 ? y % 100 : y) === Number(year))
		);
	};
}

/** Every word typed must match the title, a tag, a clip name, the notes or the date. */
export function searchPractices(practices: Practice[], query: string): Practice[] {
	// Turn every typed word into a check
	const tests = query
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.flatMap((token) => {
			// Dates are compared as dates
			const date = dateMatcher(token);
			if (date) return [(p: Practice) => date(p.date)];

			// Anything else matches the start of a word
			return words(token).map((w) => (p: Practice) => haystack(p).some((h) => h.startsWith(w)));
		});

	// Keep the practices that pass every check
	return tests.length ? practices.filter((p) => tests.every((t) => t(p))) : practices;
}

// The searchable words of each practice, saved so they're only worked out once
const haystacks = new WeakMap<Practice, string[]>();
function haystack(p: Practice): string[] {
	// Use the saved words if there are any
	let h = haystacks.get(p);

	// Otherwise collect them
	if (!h) {
		// Write the date out in full, so "november" and "tuesday" can be found
		const date = toLocalDate(p.date).toLocaleDateString('en-US', {
			weekday: 'long',
			month: 'long',
			day: 'numeric',
			year: 'numeric'
		});

		// Combine the title, tags, clip names, notes and date
		h = words([p.title, ...p.tags, ...p.clips.flatMap((c) => [c.name, c.notes ?? '']), date].join(' '));
		haystacks.set(p, h);
	}
	return h;
}
