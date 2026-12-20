// Dates are stored as YYYY-MM-DD and treated as local days.
export function toLocalDate(ymd: string): Date {
	// Split the text into numbers (JavaScript counts months from 0)
	const [y, m, d] = ymd.split('-').map(Number);
	return new Date(y, m - 1, d);
}

// Writes a date as YYYY-MM-DD
const toYMD = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Today's date as YYYY-MM-DD
export const todayYMD = () => toYMD(new Date());

// "2026-11-24" -> "11/24/26"
export const mmddyy = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}/${ymd.slice(2, 4)}`;

// "2026-11-24" -> "Tue, Nov 24, 2026"
export const formatDate = (ymd: string) =>
	toLocalDate(ymd).toLocaleDateString('en-US', {
		weekday: 'short',
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});

/** How long videos stay on the site and on Mux. supabase/3-rotation.sql must use the same number. */
export const MONTHS_KEPT = 3;

/**
 * The oldest date still shown: 3 months before the newest video. A date in the future (a typo)
 * counts as today, so it can't push every other video out.
 */
export function rotationCutoff(dates: string[]): string {
	// Find the newest date that isn't in the future
	const today = todayYMD();
	const newest = dates.reduce((a, b) => (b > a ? b : a), '');
	const [y, m, d] = (newest && newest < today ? newest : today).split('-').map(Number);

	// Go back 3 months, staying inside shorter months (May 31 -> Feb 28)
	const lastDay = new Date(y, m - MONTHS_KEPT, 0).getDate();
	const cutoff = new Date(y, m - 1 - MONTHS_KEPT, Math.min(d, lastDay));
	return toYMD(cutoff);
}

/** Catches dates that are probably typos, or too old to stay on the site. True if it's fine to save. */
export function confirmDate(ymd: string, cutoff: string): boolean {
	// Older than the cutoff: the video would be hidden, then deleted from Mux
	if (ymd < cutoff) {
		return confirm(
			`${formatDate(ymd)} is more than ${MONTHS_KEPT} months old. The video won't show on the site and will be deleted from Mux. Save it anyway?`
		);
	}

	// Up to 3 days ahead is fine; anything later needs a yes from the admin
	const ahead = (toLocalDate(ymd).getTime() - toLocalDate(todayYMD()).getTime()) / 86_400_000;
	return ahead <= 3 || confirm(`That date is ${formatDate(ymd)}, which is in the future. Save it anyway?`);
}
