// Test tools and the code being tested
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	buildPractices,
	countTags,
	hasTag,
	parseTags,
	playableOnly,
	searchPractices,
	tagLabel,
	type DrivePractice,
	type VideoRow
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

// Two sample Drive practices
const drive: DrivePractice[] = [
	{ title: '11/24/26 Practice', practice_date: '2026-11-24', folder_id: 'f1', clips: [{ id: 'a', name: 'IMG_1.MOV' }, { id: 'b', name: 'IMG_2.MOV' }] },
	{ title: '11/14/26 NAGA', practice_date: '2026-11-14', folder_id: 'f2', clips: [{ id: 'c', name: 'IMG_3.MOV' }] }
];

// Grouping
test('rows with the same date and type become one practice, newest practice first', () => {
	// Two clips from the same day
	const list = buildPractices([row({}), row({ id: 'r2', title: '12/14/26 MMA', created_at: '2026-12-15T04:00:00Z' })], drive);

	// They share one practice, listed above the older Drive ones
	assert.deepEqual(list.map((p) => p.title), ['12/14/26 Practice', '11/24/26 Practice', '11/14/26 NAGA']);
	assert.deepEqual(list[0].clips.map((c) => c.name), ['All Levels', 'MMA']);
	assert.deepEqual(list[0].tags, ['Practice', 'All Levels', 'MMA']);
});

// Older database
test('works with rows from before the Mux migration', () => {
	const [p] = buildPractices([row({ session_type: undefined, practice_date: '2026-12-11' })], []);
	assert.equal(p.type, 'openmat');
	assert.deepEqual(p.clips[0].source, { kind: 'youtube', id: 'jNQXAC9IVRw' });
});

// Drive import
test('an imported Drive clip plays from Mux; the rest of the folder stays on Drive', () => {
	// One of the folder's two clips has been imported
	const imported = row({ id: 'r3', title: 'Clip 1', youtube_id: null, drive_id: 'a', drive_folder_id: 'f1', practice_date: '2026-11-24', mux_status: 'ready', mux_playback_id: 'pb', tags: ['Knee Cut'] });
	const list = buildPractices([imported], drive);
	assert.equal(list.length, 2);
	assert.deepEqual(list[0].clips.map((c) => c.source), [{ kind: 'mux', id: 'pb' }, { kind: 'drive', id: 'b' }]);
	assert.ok(hasTag(list[0], 'knee cut'));

	// While Mux is still processing, Drive keeps serving it.
	const [busy] = buildPractices([{ ...imported, mux_status: 'processing' }], drive);
	assert.equal(busy.clips[0].source.kind, 'drive');
});

// Uploads in progress
test('unfinished uploads are hidden from visitors', () => {
	const list = buildPractices([row({ youtube_id: null, mux_status: 'waiting' })], []);
	assert.equal(list.length, 1);
	assert.equal(playableOnly(list).length, 0);
});

// Tag counts
test('tags are tidied and counted once per practice', () => {
	// Extra spaces and repeats are removed
	assert.deepEqual(parseTags(' Knee  Cut, knee cut,, MMA '), ['Knee Cut', 'MMA']);

	// Two clips with the same tag count as one practice
	const list = buildPractices([row({ tags: ['Knee Cut'] }), row({ id: 'r2', tags: ['knee cut'] })], drive);
	const counts = countTags(list);
	assert.deepEqual(counts[0], { tag: 'Practice', count: 2 });
	assert.equal(counts.find((c) => c.tag === 'Knee Cut')?.count, 1);
	assert.equal(counts.find((c) => c.tag === 'Competition')?.count, 1);
});

// The "Any" label
test('"Any" fills an empty label but is never a category', () => {
	const list = buildPractices([row({})], drive);
	assert.deepEqual(list.map(tagLabel), ['All Levels', 'Any', 'Competition']);
	assert.ok(!countTags(list).some((c) => c.tag === 'Any'));
});

// Search
test('search covers title, tags and dates', () => {
	// A shortcut that returns the titles a search finds
	const list = buildPractices([row({ tags: ['Knee Cut'], notes: 'Underhook first' })], drive);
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
