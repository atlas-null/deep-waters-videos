// Test tools and the code being tested
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rotationCutoff } from '../src/lib/dates.ts';
import {
	buildPractices,
	choiceFields,
	choiceOf,
	countTags,
	hasTag,
	parseTags,
	inRotation,
	searchPractices,
	tagLabel,
	type VideoRow,
	withoutPending
} from '../src/lib/practices.ts';

// A sample database row; each test changes only what it needs
const row = (over: Partial<VideoRow>): VideoRow => ({
	id: 'r1',
	title: 'All Levels',
	notes: null,
	practice_date: '2026-12-14',
	created_at: '2026-12-15T03:00:00Z',
	session_type: 'practice',
	youtube_id: 'jNQXAC9IVRw',
	...over
});

// Two older practices
const older = [
	row({ id: 'a', title: 'Clip 1', practice_date: '2026-11-24' }),
	row({ id: 'b', title: 'NAGA', practice_date: '2026-11-14', session_type: 'event' })
];

// Grouping
test('rows with the same date and type become one practice, newest practice first', () => {
	// Two clips from the same day
	const list = buildPractices([row({}), row({ id: 'r2', title: '12/14/26 MMA', created_at: '2026-12-15T04:00:00Z' }), ...older]);

	// They share one practice, listed above the older ones
	assert.deepEqual(list.map((p) => p.title), ['12/14/26 Practice', '11/24/26 Practice', '11/14/26 NAGA']);
	assert.deepEqual(list[0].clips.map((c) => c.name), ['All Levels', 'MMA']);
	assert.deepEqual(list[0].tags, ['Practice', 'All Levels', 'MMA']);
});

// Older database
test('works with rows from before the Mux migration', () => {
	const [p] = buildPractices([row({ session_type: undefined, practice_date: '2026-12-11' })]);
	assert.equal(p.type, 'openmat');
	assert.deepEqual(p.clips[0].source, { kind: 'missing' });
});

// Playback
test('clips play from Mux only once they are ready', () => {
	const ready = row({ youtube_id: null, mux_status: 'ready', mux_playback_id: 'pb' });
	assert.deepEqual(buildPractices([ready])[0].clips[0].source, { kind: 'mux', id: 'pb' });

	// Still processing, or failed
	assert.deepEqual(buildPractices([{ ...ready, mux_status: 'processing' }])[0].clips[0].source, { kind: 'pending', failed: false });
	assert.deepEqual(buildPractices([{ ...ready, mux_status: 'errored' }])[0].clips[0].source, { kind: 'pending', failed: true });
});

// Uploads in progress
test('unfinished uploads are hidden from visitors', () => {
	const list = buildPractices([row({ youtube_id: null, mux_status: 'waiting' })]);
	assert.equal(list.length, 1);
	assert.equal(withoutPending(list).length, 0);
});

// The 3 month window
test('only the 3 months before the newest practice are shown', () => {
	// The newest practice is Feb 14, so the cutoff is Nov 14; that day itself still counts
	const list = buildPractices([row({ practice_date: '2026-02-14' }), row({ id: 'r2', practice_date: '2025-11-14' }), row({ id: 'r3', practice_date: '2025-11-13' })]);
	assert.deepEqual(inRotation(list).map((p) => p.date), ['2026-02-14', '2025-11-14']);

	// Short months, and no videos at all
	assert.equal(rotationCutoff(['2026-05-31']), '2026-02-28');
	assert.deepEqual(inRotation([]), []);

	// A typo in the far future counts as today instead of hiding everything
	assert.equal(rotationCutoff(['2062-01-01', '2026-05-31']), rotationCutoff([]));
});

// Tag counts
test('tags are tidied and counted once per practice', () => {
	// Extra spaces and repeats are removed
	assert.deepEqual(parseTags(' Knee  Cut, knee cut,, MMA '), ['Knee Cut', 'MMA']);

	// Two clips with the same tag count as one practice
	const list = buildPractices([row({ tags: ['Knee Cut'] }), row({ id: 'r2', tags: ['knee cut'] }), ...older]);
	const counts = countTags(list);
	assert.deepEqual(counts[0], { tag: 'Practice', count: 2 });
	assert.equal(counts.find((c) => c.tag === 'Knee Cut')?.count, 1);
	assert.equal(counts.find((c) => c.tag === 'Competition')?.count, 1);
});

// The "Any" label
test('"Any" fills an empty label but is never a category', () => {
	const list = buildPractices([row({}), ...older]);
	assert.deepEqual(list.map(tagLabel), ['All Levels', 'Any', 'Competition']);
	assert.ok(!countTags(list).some((c) => c.tag === 'Any'));
});

// Search
test('search covers title, tags and dates', () => {
	// A shortcut that returns the titles a search finds
	const list = buildPractices([row({ tags: ['Knee Cut'], notes: 'Underhook first' }), ...older]);
	const titles = (q: string) => searchPractices(list, q).map((p) => p.title);

	// Titles, tags and notes
	assert.deepEqual(titles('naga'), ['11/14/26 NAGA']);
	assert.deepEqual(titles('knee cut'), ['12/14/26 Practice']);
	assert.deepEqual(titles('underh'), ['12/14/26 Practice']);

	// Every way of writing the same date
	for (const q of ['11/24', '11/24/26', '11/24/2026', '2026-11-24', 'nov 24', 'November 24, 2026'])
		assert.deepEqual(titles(q), ['11/24/26 Practice'], q);

	// A whole month, partial dates, mixed words and an empty search
	assert.equal(titles('11/2026').length, 2);
	assert.equal(titles('1/2').length, 0);
	assert.equal(titles('practice november').length, 1);
	assert.equal(titles('').length, 3);
});

// The admin's dropdown: what each choice saves, and how a saved clip reads back
test('dropdown choices save as a session type and a tag', () => {
	// Saving
	assert.deepEqual(choiceFields('Open Mat'), { session_type: 'openmat', tags: [] });
	assert.deepEqual(choiceFields('Advanced'), { session_type: 'practice', tags: ['Advanced'] });
	assert.deepEqual(choiceFields('  Knee Cut '), { session_type: 'practice', tags: ['Knee Cut'] });

	// Reading back, including older clips that only have a name
	assert.equal(choiceOf(row({ session_type: 'openmat' })), 'Open Mat');
	assert.equal(choiceOf(row({ title: '12/14/26', tags: ['Wrestling'] })), 'Wrestling');
	assert.equal(choiceOf(row({ title: '12/14/26 MMA', tags: [] })), 'MMA');
	assert.equal(choiceOf(row({ title: '12/14/26', tags: [] })), '');
});

// Leaving the dropdown on Any: no tag, "Any" beside the date, and never a category to filter by
test('videos left on Any have no tag and no category', () => {
	assert.deepEqual(choiceFields(''), { session_type: 'practice', tags: [] });
	const [practice] = buildPractices([row({ title: '12/14/26', ...choiceFields('') })]);
	assert.equal(tagLabel(practice), 'Any');
	assert.ok(!countTags([practice]).some((t) => t.tag === 'Any'));
	assert.ok(!hasTag(practice, 'Any'));
});

// Clips titled with only the date are named after their tag
test('date-only clips are named after their tag', () => {
	const [practice] = buildPractices([
		row({ id: 'a', title: '12/14/26', tags: ['Advanced'], created_at: '2026-12-15T01:00:00Z' }),
		row({ id: 'b', title: '12/14/26', tags: ['Wrestling'], created_at: '2026-12-15T02:00:00Z' })
	]);
	assert.deepEqual(practice.clips.map((c) => c.name), ['Advanced', 'Wrestling']);
	assert.ok(hasTag(practice, 'Advanced') && hasTag(practice, 'Wrestling'));
});
