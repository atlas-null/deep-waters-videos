<!--
	Plays one clip with the site's own controls: play, seek, skip, frame step, speed, volume and fullscreen.
	Keys: Space/K play, ←/→ 10 seconds, , and . one frame, < and > speed, M mute, F fullscreen.
-->
<script module lang="ts">
	// Speed and sound carry over from one clip to the next, until the page is reloaded
	const saved = { rate: 1, volume: 1, muted: false };
</script>

<script lang="ts">
	// Helpers
	import type { Attachment } from 'svelte/attachments';
	import { thumbnail } from '#lib/media.ts';
	import type { Clip } from '#lib/practices.ts';

	// The clip to play
	let { clip, title }: { clip: Clip; title: string } = $props();

	// Where it plays from
	const source = $derived(clip.source);

	// The speeds on offer, how far the skips and arrow keys jump, and one frame of a 30fps phone video
	const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
	const SKIP = 10;
	const FRAME = 1 / 30;

	// How long the controls stay up after the mouse stops moving
	const HIDE_AFTER = 2500;

	// The player's box and its video
	let frame: HTMLDivElement;
	let video = $state<HTMLVideoElement>();
	let speedButton = $state<HTMLButtonElement>();

	// What the video is doing
	let paused = $state(true);
	let currentTime = $state(0);
	let duration = $state(0);
	let buffered = $state(0);
	let waiting = $state(false);
	let failed = $state(false);

	// Sound and speed, starting from the last clip's
	let volume = $state(saved.volume);
	let muted = $state(saved.muted);
	let rate = $state(saved.rate);

	// What the controls are doing
	let fullscreen = $state(false);
	let active = $state(true);
	let speedOpen = $state(false);
	let scrubbing = $state(false);
	let hover = $state<number | null>(null);

	// A live stream's length can read as NaN or Infinity until it loads
	const length = $derived(Number.isFinite(duration) ? duration : 0);

	// Controls stay up while paused, while in use, and for a moment after the mouse moves
	const showControls = $derived(paused || active || speedOpen || scrubbing);

	// Apply the speed. Loading a stream resets playbackRate to defaultPlaybackRate, so set both.
	$effect(() => {
		if (!video) return;
		video.playbackRate = rate;
		video.defaultPlaybackRate = rate;
		saved.rate = rate;
	});

	// Remember the sound for the next clip
	$effect(() => {
		saved.volume = volume;
		saved.muted = muted;
	});

	// Shows the controls, then hides them again after a pause
	let timer: ReturnType<typeof setTimeout> | undefined;
	function wake() {
		active = true;
		clearTimeout(timer);
		timer = setTimeout(() => (active = false), HIDE_AFTER);
	}

	// Stop the timer when the player closes
	$effect(() => () => clearTimeout(timer));

	// Plays or pauses
	function toggle() {
		if (!video) return;
		if (video.paused || video.ended) video.play().catch(() => {});
		else video.pause();
	}

	// Jumps to a time, kept within the video
	function seek(to: number) {
		if (!video || !length) return;
		video.currentTime = Math.min(Math.max(to, 0), length);
		wake();
	}

	// Jumps forward or back by some seconds
	function skip(by: number) {
		if (video) seek(video.currentTime + by);
	}

	// Pauses and moves one frame forward or back
	function step(direction: 1 | -1) {
		if (!video) return;
		video.pause();
		seek(video.currentTime + direction * FRAME);
	}

	// Moves to the next speed up or down
	function changeRate(direction: 1 | -1) {
		const at = RATES.indexOf(rate);
		const next = (at < 0 ? RATES.indexOf(1) : at) + direction;
		rate = RATES[Math.min(Math.max(next, 0), RATES.length - 1)];
	}

	// Mutes, or unmutes at the last volume (full if it was dragged to zero)
	function toggleMute() {
		if (muted || volume === 0) {
			muted = false;
			if (volume === 0) volume = 1;
		} else {
			muted = true;
		}
	}

	// Fills the screen with the player, or leaves fullscreen
	function toggleFullscreen() {
		// Leave fullscreen
		if (document.fullscreenElement) {
			document.exitFullscreen().catch(() => {});
			return;
		}

		// Most browsers can put the whole player in fullscreen
		if (frame.requestFullscreen) {
			frame.requestFullscreen().catch(() => {});
			return;
		}

		// iPhones only let the video itself go fullscreen, with Apple's own controls
		(video as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | undefined)?.webkitEnterFullscreen?.();
	}

	// How much of the video has loaded past the current time
	function updateBuffered() {
		if (!video) return;

		// Find the loaded stretch that holds the current time
		const ranges = video.buffered;
		for (let i = 0; i < ranges.length; i++) {
			if (ranges.start(i) <= video.currentTime + 0.5 && ranges.end(i) >= video.currentTime) {
				buffered = ranges.end(i);
				return;
			}
		}
		buffered = 0;
	}

	// A time as a share of the video, for the seek bar
	const percent = (time: number) => (length ? (time / length) * 100 : 0);

	// Formats seconds as 1:05, or 1:02:05 past an hour
	function clock(seconds: number) {
		// Treat a missing time as zero
		const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;

		// Split into hours, minutes and seconds
		const h = Math.floor(total / 3600);
		const m = Math.floor((total % 3600) / 60);
		const s = String(total % 60).padStart(2, '0');
		return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
	}

	// The time under the mouse on the seek bar
	function hoverAt(e: PointerEvent & { currentTarget: HTMLElement }) {
		// Touch screens have no hover
		if (e.pointerType !== 'mouse' || !length) return;

		// Turn the mouse's position into a time
		const box = e.currentTarget.getBoundingClientRect();
		hover = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1) * length;
	}

	// Whether the last click was a mouse or a finger: only a mouse double click goes fullscreen
	let lastPointer = 'mouse';

	// A click plays or pauses. A tap on a phone first brings back hidden controls.
	function onSurface(e: PointerEvent) {
		// Only the main button or a finger
		if (e.button !== 0) return;
		lastPointer = e.pointerType;

		// A tap while the controls are hidden only shows them
		if (e.pointerType !== 'mouse' && !paused && !active) {
			wake();
			return;
		}
		toggle();
		wake();
	}

	// Keyboard shortcuts, anywhere in the dialog
	function onkeydown(e: KeyboardEvent) {
		// Leave shortcuts that belong to the browser alone
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
		if (source.kind !== 'mux' || !video) return;

		// Leave typing, the volume slider and the speed menu alone
		const target = e.target as HTMLElement;
		if (target.closest('input:not([data-seek]), textarea, select, [contenteditable], [role="menu"]')) return;

		// A focused button already answers Space and Enter
		if ((e.key === ' ' || e.key === 'Enter') && target.closest('button')) return;

		// What each key does
		const actions: Record<string, () => void> = {
			' ': toggle,
			k: toggle,
			ArrowLeft: () => skip(-SKIP),
			ArrowRight: () => skip(SKIP),
			',': () => step(-1),
			'.': () => step(1),
			'<': () => changeRate(-1),
			'>': () => changeRate(1),
			m: toggleMute,
			f: toggleFullscreen
		};

		// Run it, and keep the page from scrolling
		const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
		if (!action) return;
		e.preventDefault();
		action();
		wake();
	}

	// When the speed menu opens, move the keyboard focus to the current speed
	const focusCurrent: Attachment<HTMLElement> = (menu) => {
		menu.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
	};

	// Closes the speed menu and returns the focus to its button
	function closeSpeed() {
		speedOpen = false;
		speedButton?.focus();
	}

	// Keys inside the speed menu: arrows move between speeds, Escape closes it
	function menuKeys(e: KeyboardEvent) {
		// Close without closing the dialog too
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			closeSpeed();
		}

		// Move to the speed above or below
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const here = document.activeElement;
			const next = e.key === 'ArrowDown' ? here?.nextElementSibling : here?.previousElementSibling;
			(next as HTMLElement | null)?.focus();
		}
	}

	// Mux streams are HLS: hls.js plays them everywhere except iPhones, which do it natively.
	const stream =
		(id: string): Attachment<HTMLVideoElement> =>
		(element) => {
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
						element.src = url;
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
					hls.attachMedia(element);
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

<svelte:window
	{onkeydown}
	onpointerup={() => (scrubbing = false)}
	onpointerdown={(e) => speedOpen && !speedButton?.parentElement?.contains(e.target as Node) && (speedOpen = false)}
/>
<svelte:document onfullscreenchange={() => (fullscreen = document.fullscreenElement === frame)} />

<!-- The player's icons, drawn on a 24px grid -->
{#snippet icon(name: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		{#if name === 'play'}
			<path d="M8 5.5v13l10.5-6.5z" />
		{:else if name === 'pause'}
			<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
		{:else if name === 'back'}
			<polyline class="line" points="2 4 2 9.5 7.5 9.5" />
			<path class="line" d="M4.3 15a8.5 8.5 0 1 0 1.8-8.6L2 9.5" />
			<text x="12.5" y="15.6">{SKIP}</text>
		{:else if name === 'forward'}
			<polyline class="line" points="22 4 22 9.5 16.5 9.5" />
			<path class="line" d="M19.7 15a8.5 8.5 0 1 1-1.8-8.6L22 9.5" />
			<text x="11.5" y="15.6">{SKIP}</text>
		{:else if name === 'frame-back'}
			<path d="M5.5 6H8v12H5.5zM19 6v12l-9.5-6z" />
		{:else if name === 'frame-forward'}
			<path d="M16 6h2.5v12H16zM5 6v12l9.5-6z" />
		{:else if name === 'muted'}
			<path d="M3.5 9.5v5H7l4.5 4.5V5L7 9.5z" />
			<path class="line" d="m15.5 9.5 5 5m0-5-5 5" />
		{:else if name === 'volume'}
			<path d="M3.5 9.5v5H7l4.5 4.5V5L7 9.5z" />
			<path class="line" d="M15 9a4 4 0 0 1 0 6" />
			{#if volume > 0.5}<path class="line" d="M17.8 6.3a8 8 0 0 1 0 11.4" />{/if}
		{:else if name === 'fullscreen'}
			<path class="line" d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />
		{:else if name === 'exit-fullscreen'}
			<path class="line" d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5" />
		{:else if name === 'check'}
			<path class="line" d="m5 12.5 4.5 4.5L19 7.5" />
		{/if}
	</svg>
{/snippet}

<div
	role="region"
	aria-label="Video player"
	class={['frame', fullscreen && 'full', !showControls && 'idle']}
	bind:this={frame}
	onpointermove={(e) => e.pointerType === 'mouse' && wake()}
	onpointerleave={(e) => e.pointerType === 'mouse' && (active = false)}
>
	{#if source.kind === 'mux'}
		<!-- svelte-ignore a11y_media_has_caption (practice footage has no captions) -->
		<video
			{@attach stream(source.id)}
			bind:this={video}
			bind:paused
			bind:currentTime
			bind:duration
			bind:volume
			bind:muted
			poster={thumbnail(clip)}
			aria-label={title}
			autoplay
			playsinline
			onprogress={updateBuffered}
			ontimeupdate={updateBuffered}
			onwaiting={() => (waiting = true)}
			onplaying={() => (waiting = false)}
			oncanplay={() => (waiting = false)}
			onerror={() => (failed = true)}
		></video>

		{#if failed}
			<p>This video couldn't be played. Check your connection and try again.</p>
		{:else}
			<!-- Clicks on the picture: play or pause, and a double click for fullscreen. The keyboard has its own shortcuts. -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="surface" onpointerup={onSurface} ondblclick={() => lastPointer === 'mouse' && toggleFullscreen()}></div>

			<!-- A big play button while paused, a spinner while loading -->
			{#if paused}
				<button type="button" class="big" onclick={toggle} aria-label="Play">{@render icon('play')}</button>
			{:else if waiting}
				<div class="spinner" aria-hidden="true"></div>
			{/if}

			<div class={['controls', showControls && 'shown']}>
				<!-- Seek bar: what has played, what has loaded, and the time under the mouse -->
				<!-- svelte-ignore a11y_no_static_element_interactions (the slider inside takes the keyboard) -->
				<div class="seek" style:--played="{percent(currentTime)}%" style:--loaded="{percent(buffered)}%" onpointermove={hoverAt} onpointerleave={() => (hover = null)}>
					<div class="track"><div class="loaded"></div><div class="played"></div><div class="thumb"></div></div>
					{#if hover !== null}<span class="tip" style:--at="{percent(hover)}%">{clock(hover)}</span>{/if}
					<input
						data-seek
						type="range"
						min="0"
						max={length || 1}
						step="any"
						value={currentTime}
						aria-label="Seek"
						aria-valuetext="{clock(currentTime)} of {clock(length)}"
						oninput={(e) => seek(Number(e.currentTarget.value))}
						onpointerdown={() => (scrubbing = true)}
					/>
				</div>

				<div class="row">
					<!-- Skip back, frame back, play, frame forward, skip forward -->
					<button type="button" onclick={() => skip(-SKIP)} aria-label="Back {SKIP} seconds" title="Back {SKIP} seconds (←)">{@render icon('back')}</button>
					<button type="button" onclick={() => step(-1)} aria-label="Previous frame" title="Previous frame (,)">{@render icon('frame-back')}</button>
					<button type="button" onclick={toggle} aria-label={paused ? 'Play' : 'Pause'} title="{paused ? 'Play' : 'Pause'} (K)">{@render icon(paused ? 'play' : 'pause')}</button>
					<button type="button" onclick={() => step(1)} aria-label="Next frame" title="Next frame (.)">{@render icon('frame-forward')}</button>
					<button type="button" onclick={() => skip(SKIP)} aria-label="Forward {SKIP} seconds" title="Forward {SKIP} seconds (→)">{@render icon('forward')}</button>

					<!-- Sound -->
					<div class="sound">
						<button type="button" onclick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} title="{muted ? 'Unmute' : 'Mute'} (M)">{@render icon(muted || volume === 0 ? 'muted' : 'volume')}</button>
						<input
							type="range"
							min="0"
							max="1"
							step="0.05"
							value={muted ? 0 : volume}
							style:--level="{(muted ? 0 : volume) * 100}%"
							aria-label="Volume"
							oninput={(e) => {
								volume = Number(e.currentTarget.value);
								muted = volume === 0;
							}}
						/>
					</div>

					<!-- Time played, and the video's length -->
					<span class="time">{clock(currentTime)}<span class="length">{' / '}{clock(length)}</span></span>

					<!-- Speed menu -->
					<div class="speed">
						<button
							type="button"
							class="rate"
							bind:this={speedButton}
							onclick={() => (speedOpen = !speedOpen)}
							aria-haspopup="menu"
							aria-expanded={speedOpen}
							aria-label="Playback speed: {rate}x"
							title="Playback speed (&lt; and &gt;)">{rate}x</button
						>
						{#if speedOpen}
							<!-- svelte-ignore a11y_interactive_supports_focus (the speeds inside take the focus) -->
							<div class="menu" role="menu" aria-label="Playback speed" tabindex="-1" onkeydown={menuKeys} {@attach focusCurrent}>
								{#each RATES.toReversed() as option (option)}
									<button
										type="button"
										role="menuitemradio"
										aria-checked={option === rate}
										tabindex="-1"
										onclick={() => {
											rate = option;
											closeSpeed();
										}}
									>
										{option === 1 ? 'Normal' : `${option}x`}
										{#if option === rate}{@render icon('check')}{/if}
									</button>
								{/each}
							</div>
						{/if}
					</div>

					<!-- Fullscreen -->
					<button type="button" onclick={toggleFullscreen} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} title="{fullscreen ? 'Exit fullscreen' : 'Fullscreen'} (F)">{@render icon(fullscreen ? 'exit-fullscreen' : 'fullscreen')}</button>
				</div>
			</div>
		{/if}
	{:else if source.kind === 'missing'}
		<p>This video isn't available here yet.</p>
	{:else}
		<p>{source.failed ? "Mux couldn't process this video. Delete it and upload it again." : 'This video is still being processed.'}</p>
	{/if}
</div>

<style>
	/* The player's box: 16:9, never taller than most of the screen */
	.frame {
		position: relative;
		aspect-ratio: 16 / 9;
		max-height: 70vh;
		width: 100%;
		overflow: hidden;
		background: #000;
		color: #fff;
		container-type: inline-size;
		user-select: none;
		-webkit-user-select: none;
	}
	.frame.full {
		max-height: none;
		aspect-ratio: auto;
		height: 100%;
	}
	.frame.idle {
		cursor: none;
	}

	/* The picture, its click area and the messages all fill the box */
	video,
	.surface,
	p {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		border: 0;
	}
	video {
		object-fit: contain;
	}
	p {
		display: grid;
		place-items: center;
		padding: 24px;
		background: #000;
		text-align: center;
	}

	/* Icons */
	svg {
		width: 24px;
		height: 24px;
		fill: currentColor;
	}
	.line {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	text {
		font-size: 7.5px;
		font-weight: 700;
		text-anchor: middle;
	}

	/* Buttons in the player */
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 38px;
		height: 38px;
		padding: 0;
		background: none;
		border: 0;
		border-radius: var(--radius);
		color: inherit;
		cursor: pointer;
	}
	button:hover {
		background: rgb(255 255 255 / 0.12);
	}
	button:focus-visible {
		outline-offset: -2px;
	}

	/* The big play button in the middle */
	.big {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 64px;
		height: 64px;
		translate: -50% -50%;
		background: rgb(0 0 0 / 0.55);
		border-radius: 8px;
	}
	.big:hover {
		background: var(--brand);
	}
	.big svg {
		width: 34px;
		height: 34px;
	}

	/* Loading spinner */
	.spinner {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 44px;
		height: 44px;
		margin: -22px 0 0 -22px;
		border: 3px solid rgb(255 255 255 / 0.25);
		border-top-color: #fff;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
		pointer-events: none;
	}
	@keyframes spin {
		to {
			rotate: 1turn;
		}
	}

	/* The control bar, over a shadow at the bottom of the video, fading out while playing */
	.controls {
		position: absolute;
		inset: auto 0 0;
		padding: 28px 10px 6px;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.75));
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.2s;
	}
	.controls.shown {
		opacity: 1;
		pointer-events: auto;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 2px;
	}

	/* Seek bar: a thin track that thickens under the mouse, with an invisible slider on top */
	.seek {
		position: relative;
		height: 18px;
		margin: 0 4px;
	}
	.track {
		position: absolute;
		inset: 7px 0 auto;
		height: 4px;
		background: rgb(255 255 255 / 0.25);
		border-radius: 2px;
		transition:
			height 0.1s,
			top 0.1s;
	}
	.seek:hover .track,
	.seek:has(:focus-visible) .track {
		top: 6px;
		height: 6px;
	}
	.seek:has(:focus-visible) .track {
		outline: 2px solid var(--accent);
		outline-offset: 3px;
	}
	.loaded,
	.played {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: inherit;
	}
	.loaded {
		width: var(--loaded);
		background: rgb(255 255 255 / 0.35);
	}
	.played {
		width: var(--played);
		background: var(--brand);
	}
	.thumb {
		position: absolute;
		top: 50%;
		left: var(--played);
		width: 13px;
		height: 13px;
		translate: -50% -50%;
		background: #fff;
		border-radius: 50%;
	}
	.seek input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	.tip {
		position: absolute;
		bottom: 22px;
		left: clamp(22px, var(--at), calc(100% - 22px));
		translate: -50% 0;
		padding: 3px 7px;
		background: rgb(0 0 0 / 0.8);
		border-radius: var(--radius);
		font-size: 0.78rem;
		font-variant-numeric: tabular-nums;
		pointer-events: none;
	}

	/* Volume: the slider opens out from the speaker on hover */
	.sound {
		display: flex;
		align-items: center;
	}
	.sound input {
		width: 0;
		height: 4px;
		margin: 0;
		appearance: none;
		background: linear-gradient(to right, #fff var(--level), rgb(255 255 255 / 0.3) var(--level));
		border-radius: 2px;
		opacity: 0;
		cursor: pointer;
		transition:
			width 0.15s,
			opacity 0.15s,
			margin 0.15s;
	}
	.sound:hover input,
	.sound:focus-within input {
		width: 72px;
		margin: 0 10px 0 4px;
		opacity: 1;
	}
	.sound input::-webkit-slider-thumb {
		width: 12px;
		height: 12px;
		appearance: none;
		background: #fff;
		border-radius: 50%;
	}
	.sound input::-moz-range-thumb {
		width: 12px;
		height: 12px;
		background: #fff;
		border: 0;
		border-radius: 50%;
	}

	/* Time, pushing the speed and fullscreen buttons to the right */
	.time {
		margin: 0 auto 0 8px;
		font-size: 0.82rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	/* Speed button and its menu, which opens upward */
	.speed {
		position: relative;
	}
	.rate {
		width: auto;
		min-width: 44px;
		padding: 0 8px;
		font-size: 0.85rem;
		font-weight: 600;
	}
	.menu {
		position: absolute;
		right: 0;
		bottom: calc(100% + 6px);
		min-width: 128px;
		padding: 4px;
		background: rgb(12 20 16 / 0.94);
		border: 1px solid rgb(255 255 255 / 0.12);
		border-radius: var(--radius);
	}
	.menu button {
		display: flex;
		justify-content: space-between;
		width: 100%;
		height: 34px;
		padding: 0 10px;
		font-size: 0.85rem;
	}
	.menu svg {
		width: 16px;
		height: 16px;
		color: var(--brand);
	}

	/* Small players (phones): tighter buttons, no volume (phones use their own buttons), time played only */
	@container (max-width: 460px) {
		button {
			width: 34px;
			height: 34px;
		}
		.sound,
		.length {
			display: none;
		}
		.time {
			margin-left: 4px;
		}
		.controls {
			padding: 24px 4px 2px;
		}
	}
</style>
