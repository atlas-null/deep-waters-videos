<script lang="ts">
	import type { Attachment } from 'svelte/attachments';

	// The current choice, shared with the page
	let { value = $bindable() }: { value: 'newest' | 'oldest' } = $props();

	// The menu's choices
	const options = [
		{ value: 'newest', label: 'Newest' },
		{ value: 'oldest', label: 'Oldest' }
	] as const;

	// Whether the menu is showing, and the button that opens it
	let open = $state(false);
	let trigger: HTMLButtonElement;

	// When the menu opens, move the keyboard focus to the current choice
	const focusCurrent: Attachment<HTMLElement> = (menu) => {
		menu.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
	};

	// Picks a choice and closes the menu
	function choose(next: 'newest' | 'oldest') {
		value = next;
		close();
	}

	// Closes the menu and returns the focus to the button
	function close() {
		open = false;
		trigger.focus();
	}

	// Keyboard controls
	function onkeydown(e: KeyboardEvent) {
		// Closed: the down arrow opens the menu
		if (!open) {
			// Stop the page from scrolling, then open
			if (e.key === 'ArrowDown') {
				e.preventDefault();
				open = true;
			}
			return;
		}

		// Open: Escape closes it, and the arrows move between choices
		if (e.key === 'Escape') close();
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();

			// With two options, up and down both mean "the other one".
			const other = document.activeElement?.nextElementSibling ?? document.activeElement?.previousElementSibling;
			(other as HTMLElement | null)?.focus();
		}
	}

	// Clicking or tabbing anywhere else closes the menu.
	function onfocusout(e: FocusEvent & { currentTarget: HTMLElement }) {
		if (!e.currentTarget.contains(e.relatedTarget as Node | null)) open = false;
	}
</script>

<svelte:window onpointerdown={(e) => open && !trigger.parentElement?.contains(e.target as Node) && (open = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions (keys are handled for the button and menu inside) -->
<div class={['sort', open && 'open']} {onkeydown} {onfocusout}>
	<button type="button" class="trigger" bind:this={trigger} onclick={() => (open = !open)} aria-haspopup="menu" aria-expanded={open} aria-label="Sort by date: {value}">
		{options.find((o) => o.value === value)?.label}
		<svg class="arrow" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
	</button>
	{#if open}
		<div class="menu" role="menu" aria-label="Sort by date" {@attach focusCurrent}>
			{#each options as option (option.value)}
				<button type="button" role="menuitemradio" aria-checked={value === option.value} tabindex="-1" onclick={() => choose(option.value)}>
					{option.label}
					{#if value === option.value}
						<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
					{/if}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.sort {
		position: relative;
		width: 116px;
	}
	button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		height: 40px;
		padding: 0 12px 0 14px;
		background: none;
		border: 0;
		font-size: 0.9rem;
		text-align: left;
	}
	svg {
		flex: none;
		fill: none;
		stroke: var(--accent);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.trigger {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.trigger:hover {
		border-color: var(--brand);
	}
	button:focus-visible {
		outline-offset: -2px;
	}
	.arrow {
		stroke: var(--muted);
		stroke-width: 2;
	}
	/* Open: the button and menu join into one box, rounded only at its outer corners. */
	.open .trigger {
		border-color: var(--line);
		border-radius: var(--radius) var(--radius) 0 0;
	}
	.open .arrow {
		transform: rotate(180deg);
	}
	.menu {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		z-index: 1;
		overflow: hidden;
		background: var(--surface);
		border: 1px solid var(--line);
		border-top: 0;
		border-radius: 0 0 var(--radius) var(--radius);
		box-shadow: 0 8px 20px rgb(0 0 0 / 0.25);
	}
	.menu button:hover,
	.menu button:focus {
		background: var(--surface-2);
	}
</style>
