// Types
import type { Clip } from './practices.ts';

// The picture shown for a clip. Clips that aren't on Mux yet borrow the one from YouTube.
export function thumbnail(clip: Clip): string | null {
	if (clip.source.kind === 'mux') return `https://image.mux.com/${clip.source.id}/thumbnail.webp?width=640`;
	if (clip.row.youtube_id) return `https://img.youtube.com/vi/${clip.row.youtube_id}/hqdefault.jpg`;
	return null;
}
