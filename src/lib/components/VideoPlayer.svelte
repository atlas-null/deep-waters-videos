<!-- Plays one clip. The custom player controls will go here, on the Mux <video>. -->
<script lang="ts">
	// Helpers
	import type { Attachment } from 'svelte/attachments';
	import { thumbnail } from '#lib/media.ts';
	import type { ClipSource } from '#lib/practices.ts';

	// The clip to play
	let { source, title }: { source: ClipSource; title: string } = $props();

	// True if the video couldn't be played
	let failed = $state(false);

	// Mux streams are HLS: hls.js plays them everywhere except iPhones, which do it natively.
	const stream =
		(id: string): Attachment<HTMLVideoElement> =>
		(video) => {
			// The stream's address
			const url = `https://stream.mux.com/${id}.m3u8`;

			// Keeps track of whether the player was closed while still loading
			let stopped = false;
			let stop = () => {};
			failed = false;

			// Load hls.js only when a Mux video is opened
			import('hls.js').then(
				({ default: Hls }) => {
					// The player was closed in the meantime
					if (stopped) return;

					// iPhones play the stream directly
					if (!Hls.isSupported()) {
						video.src = url;
						return;
					}

					// Everything else plays it through hls.js
					const hls = new Hls({ capLevelToPlayerSize: true });

					// Show a message if playback breaks for good
					hls.on(Hls.Events.ERROR, (_event, data) => {
						if (data.fatal) failed = true;
					});

					// Connect the stream to the video element
					hls.loadSource(url);
					hls.attachMedia(video);
					stop = () => hls.destroy();
				},
				() => (failed = true)
			);

			// Clean up when the player closes
			return () => {
				stopped = true;
				stop();
			};
		};
</script>

<div class="frame">
	{#if source.kind === 'mux'}
		<!-- svelte-ignore a11y_media_has_caption (practice footage has no captions) -->
		<video {@attach stream(source.id)} poster={thumbnail(source)} aria-label={title} controls autoplay playsinline onerror={() => (failed = true)}></video>
		{#if failed}<p>This video couldn't be played. Check your connection and try again.</p>{/if}
	{:else if source.kind === 'youtube'}
		<iframe src="https://www.youtube-nocookie.com/embed/{source.id}?playsinline=1&rel=0&autoplay=1" {title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>
	{:else if source.kind === 'drive'}
		<iframe src="https://drive.google.com/file/d/{encodeURIComponent(source.id)}/preview" {title} allow="autoplay; fullscreen"></iframe>
	{:else}
		<p>{source.failed ? "Mux couldn't process this video. Delete it and upload it again." : 'This video is still being processed.'}</p>
	{/if}
</div>

<style>
	.frame {
		position: relative;
		aspect-ratio: 16 / 9;
		max-height: 70vh;
		width: 100%;
		background: #000;
	}
	video,
	iframe,
	p {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		border: 0;
	}
	p {
		display: grid;
		place-items: center;
		padding: 24px;
		background: #000;
		color: #fff;
		text-align: center;
	}
</style>
