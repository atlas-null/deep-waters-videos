// Types
import type { ClipSource } from './practices.ts';

// The picture shown for a clip, depending on where it's hosted
export function thumbnail(source: ClipSource): string | null {
	switch (source.kind) {
		case 'mux':
			return `https://image.mux.com/${source.id}/thumbnail.webp?width=640`;
		case 'youtube':
			return `https://img.youtube.com/vi/${source.id}/hqdefault.jpg`;
		case 'drive':
			return `https://drive.google.com/thumbnail?id=${encodeURIComponent(source.id)}&sz=w640`;
		case 'pending':
			return null;
	}
}

/** Where to open the clip outside this site. Mux videos only live here. */
export function externalUrl(source: ClipSource): string | null {
	if (source.kind === 'youtube') return `https://youtu.be/${source.id}`;
	if (source.kind === 'drive') return `https://drive.google.com/file/d/${encodeURIComponent(source.id)}/view`;
	return null;
}
