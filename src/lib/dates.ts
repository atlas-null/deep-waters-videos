// Dates are stored as YYYY-MM-DD and treated as local days.
export function toLocalDate(ymd: string): Date {
	// Split the text into numbers (JavaScript counts months from 0)
	const [y, m, d] = ymd.split('-').map(Number);
	return new Date(y, m - 1, d);
}

// Today's date as YYYY-MM-DD
export function todayYMD(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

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

/** Guards against typos like 2062: true if the date is close enough, or the admin confirms it. */
export function confirmDate(ymd: string): boolean {
	// How many days from today the date is
	const ahead = (toLocalDate(ymd).getTime() - toLocalDate(todayYMD()).getTime()) / 86_400_000;

	// Up to 3 days ahead is fine; anything later needs a yes from the admin
	return ahead <= 3 || confirm(`That date is ${formatDate(ymd)}, which is in the future. Save it anyway?`);
}
