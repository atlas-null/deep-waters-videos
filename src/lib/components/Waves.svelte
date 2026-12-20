<!--
	Four flat bands of wave, from dark green at the back to lighter green at the front, filling the box they sit in.
	Colors come from --wave-1 (back) to --wave-4 (front). With `flow`, the bands drift sideways as the page
	scrolls (back when it scrolls up), each at its own speed, and glide to a stop.
-->
<script lang="ts">
	// Whether the waves follow the page's scrolling
	let { flow = false }: { flow?: boolean } = $props();

	// Each band: where its middle sits on a 320-tall box, how high its crests rise,
	// how far it drifts per pixel scrolled, and where along its wave it starts
	const BANDS = [
		{ y: 110, rise: 44, speed: 0.12, phase: 0 },
		{ y: 168, rise: 38, speed: 0.22, phase: 0.35 },
		{ y: 222, rise: 30, speed: 0.36, phase: 0.7 },
		{ y: 270, rise: 22, speed: 0.55, phase: 0.2 }
	];

	// Two whole waves side by side, so sliding one wave's width along loops without a seam
	const path = (y: number, rise: number) => `M0 ${y}Q360 ${y - 2 * rise} 720 ${y}T1440 ${y}T2160 ${y}T2880 ${y}V320H0Z`;

	// The box and its bands
	let box: HTMLDivElement;
	let layers: SVGSVGElement[] = [];

	// Slides each band along for a scroll position, wrapping round after one wave
	function place(scroll: number) {
		const width = box.clientWidth;
		layers.forEach((layer, i) => {
			const band = BANDS[i];
			const shift = (((scroll * band.speed + band.phase * width) % width) + width) % width;
			layer.style.transform = `translateX(${-shift}px)`;
		});
	}

	// Follow the scrolling, easing towards it a little each frame so the waves glide
	$effect(() => {
		// Where the waves are drawn, and the pending animation frame
		const moving = flow && !matchMedia('(prefers-reduced-motion: reduce)').matches;
		let shown = moving ? scrollY : 0;
		let frame = 0;

		// One frame: close part of the gap to the real scroll position, and keep going until caught up
		const tick = () => {
			shown += (scrollY - shown) * 0.08;
			if (Math.abs(scrollY - shown) < 0.5) shown = scrollY;
			place(shown);
			frame = shown === scrollY ? 0 : requestAnimationFrame(tick);
		};

		// Start a glide when the page scrolls
		const onscroll = () => {
			if (moving && !frame) frame = requestAnimationFrame(tick);
		};

		// Redraw when the window changes size, since a wave is one box wide
		const onresize = () => place(shown);

		// Draw now, then listen
		place(shown);
		addEventListener('scroll', onscroll, { passive: true });
		addEventListener('resize', onresize);

		// Stop listening when the waves go away
		return () => {
			removeEventListener('scroll', onscroll);
			removeEventListener('resize', onresize);
			cancelAnimationFrame(frame);
		};
	});
</script>

<div class="waves" bind:this={box} aria-hidden="true">
	{#each BANDS as band, i (i)}
		<svg bind:this={layers[i]} viewBox="0 0 2880 320" preserveAspectRatio="none" style:fill="var(--wave-{i + 1})">
			<path d={path(band.y, band.rise)} />
		</svg>
	{/each}
</div>

<style>
	.waves {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	/* Each band is two waves wide, and slides left and right */
	svg {
		position: absolute;
		top: 0;
		left: 0;
		width: 200%;
		height: 100%;
		will-change: transform;
	}
</style>
