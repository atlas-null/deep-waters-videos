// Turns database rows into the practices shown on the site.
// Plain functions only, so the tests can use them too.
import { mmddyy, rotationCutoff, toLocalDate } from './dates.ts';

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
	mux_playback_id?: string | null;
	mux_status?: 'waiting' | 'processing' | 'ready' | 'errored' | 'expired' | null;
}

// Clips only play from Mux. "missing" ones were added as YouTube links and aren't on Mux yet;
// "pending" ones were uploaded here and are still being processed.
export type ClipSource =
	| { kind: 'mux'; id: string }
	| { kind: 'missing' }
	| { kind: 'pending'; failed: boolean };

// One video inside a practice
export interface Clip {
	key: string;
	name: string;
	notes: string | null;
	source: ClipSource;
	/** The database row behind this clip. */
	row: VideoRow;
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
	clips: Clip[];
	addedAt: string;
}

// Clip names that double as categories.
const CLIP_CATEGORIES = ['Advanced', 'All Levels', 'Beginners', 'Gi', 'No Gi', 'MMA', 'Sparring', 'Wrestling'];

// True if the date is a Friday
const isFriday = (ymd: string) => toLocalDate(ymd).getDay() === 5;

/** Fridays are open mat at the gym. */
export const defaultTypeFor = (ymd: string): SessionType => (ymd && isFriday(ymd) ? 'openmat' : 'practice');

// The choices in the admin's dropdown. Open Mat is a kind of session; the rest are practice tags.
export const CHOICES = ['All Levels', 'Advanced', 'Wrestling', 'MMA', 'Open Mat'] as const;

// The dropdown's starting value, shown greyed out as "Any": a practice with no tag. "Any" is only
// shown beside the date (see tagLabel), so these videos never get a category of their own.
export const ANY = '';

/** What a dropdown choice (or a custom one) saves on a clip. Any saves a practice with no tags. */
export function choiceFields(choice: string): { session_type: SessionType; tags: string[] } {
	// Open Mat is its own kind of session, with no tag
	if (choice === 'Open Mat') return { session_type: 'openmat', tags: [] };

	// Everything else is a practice, tagged with the choice
	return { session_type: 'practice', tags: parseTags(choice) };
}

/** The dropdown choice that matches a saved clip, for the edit form. Older clips may give back a custom text. */
export function choiceOf(row: VideoRow): string {
	// Open mats, then the clip's own tag
	const type = row.session_type ?? defaultTypeFor(row.practice_date);
	if (type === 'openmat') return 'Open Mat';
	if (row.tags?.length) return row.tags.join(', ');

	// Older clips: competitions and seminars by their name or kind, practices by their clip name, else Any
	return stripDate(row.title) || (type === 'practice' ? ANY : TYPES[type]);
}

/** "11/30/26 Advanced" -> "Advanced" */
export const stripDate = (title: string) =>
	title.replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*[-–—:]?\s*/, '').trim();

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

// Works out whether a clip is ready to play
function sourceOf(row: VideoRow): ClipSource {
	if (row.mux_status === 'ready' && row.mux_playback_id) return { kind: 'mux', id: row.mux_playback_id };
	if (row.youtube_id) return { kind: 'missing' };
	return { kind: 'pending', failed: row.mux_status === 'errored' };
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
	const rows = p.clips.map((c) => c.row);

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
export function buildPractices(rows: VideoRow[]): Practice[] {
	// Videos with the same date and type are one practice, with the oldest upload first
	const practices: Practice[] = [];
	const groups = new Map<string, VideoRow[]>();
	const oldestFirst = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at));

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
				clips: group.map((row, i) => ({
					key: row.id,
					// Older clips have a name after the date; newer ones are named by their tag
					name: stripDate(row.title) || row.tags?.[0] || `Clip ${i + 1}`,
					notes: row.notes,
					source: sourceOf(row),
					row
				}))
			})
		);
	}

	// Newest first; on the same day, the most recently added first
	return practices.sort((a, b) => b.date.localeCompare(a.date) || b.addedAt.localeCompare(a.addedAt));
}

/** Keeps the last 3 months, counted back from the newest practice. */
export function inRotation(practices: Practice[]): Practice[] {
	const cutoff = rotationCutoff(practices.map((p) => p.date));
	return practices.filter((p) => p.date >= cutoff);
}

/** Visitors don't see clips that are still uploading or processing. */
export function withoutPending(practices: Practice[]): Practice[] {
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
