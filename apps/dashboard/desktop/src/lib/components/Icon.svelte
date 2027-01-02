<script lang="ts">
	import {
		Icon as MagnoliaIcon,
		type IconName,
	} from '@highlanderrobotics/magnolia-svelte/v2';

	let {
		name,
		size = 24,
		fill = false,
		class: className = '',
	}: { name: string; size?: number; fill?: boolean; class?: string } = $props();

	// Translate legacy names to the same glyph artwork used by Magnolia controls.
	const aliases: Record<string, IconName> = {
		add: 'plus',
		arrow_upward: 'arrow-up',
		arrow_downward: 'arrow-down',
		bar_chart: 'chart-column',
		check_circle: 'circle-check',
		chevron_right: 'chevron-right',
		navigate_next: 'chevron-right',
		chevron_left: 'chevron-left',
		keyboard_arrow_up: 'chevron-up',
		keyboard_arrow_down: 'chevron-down',
		expand_less: 'chevron-up',
		arrow_drop_up: 'chevron-up',
		arrow_drop_down: 'chevron-down',
		close: 'x',
		content_copy: 'copy',
		delete: 'trash',
		description: 'file',
		edit: 'pencil',
		error: 'circle-alert',
		warning: 'triangle-alert',
		filter_list: 'list-filter',
		compare_arrows: 'arrow-left-right',
		group: 'users',
		user: 'user',
		users: 'users',
		person_add: 'user-plus',
		group_add: 'user-plus',
		today: 'calendar',
		home: 'house',
		assignment: 'clipboard-list',
		grid_view: 'layout-dashboard',
		supervised_user_circle: 'users',
		format_list_numbered: 'list-ordered',
		more_horiz: 'ellipsis',
		qr_code_scanner: 'scan-qr-code',
		refresh: 'refresh-cw',
		undo: 'undo-2',
		schedule: 'clock',
		play_arrow: 'play',
		unfold_more: 'chevrons-up-down',
		archive: 'inbox',
		unarchive: 'upload',
		loop: 'refresh-cw',
		sports_score: 'flag',
		dangerous: 'circle-stop',
		arrow_up: 'arrow-up',
		arrow_down: 'arrow-down',
		'arrow-up': 'arrow-up',
		'arrow-down': 'arrow-down',
		'chevron-left': 'chevron-left',
		'chevron-right': 'chevron-right',
		'clipboard-list': 'clipboard-list',
		'list-ordered': 'list-ordered',
		check: 'check',
		download: 'download',
		flag: 'flag',
		search: 'search',
		settings: 'settings',
		shield: 'shield',
		star: 'star',
		upload: 'upload',
		external_link: 'external-link',
	};
	const canonical = $derived(
		Object.hasOwn(aliases, name) ? aliases[name] : undefined,
	);
	const density = $derived(
		size <= 15 ? 14 : size <= 18 ? 16 : size <= 22 ? 20 : 24,
	);
	const solid = $derived(
		fill && (name === 'star' || name === 'flag' || name === 'check_circle'),
	);
</script>

<span
	class="app-glyph {className}"
	data-app-glyph={name}
	style:width="{size}px"
	style:height="{size}px"
	aria-hidden="true"
>
	{#if canonical && !solid}
		<MagnoliaIcon
			name={canonical}
			size={density}
			style="width:{size}px;height:{size}px"
		/>
	{:else}
		<!-- Missing and filled variants use the same 24px outline grid, never a font ligature. -->
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			{#if name === 'star'}
				<path
					fill="currentColor"
					d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z"
				/>
			{:else if name === 'flag'}
				<path d="M5 21V4" /><path
					fill="currentColor"
					d="M5 5c5-3 9 3 14 0v11c-5 3-9-3-14 0Z"
				/>
			{:else if name === 'check_circle'}
				<path
					fill="currentColor"
					fill-rule="evenodd"
					stroke="none"
					d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.7 6.6a1 1 0 0 1 0 1.4l-5.6 5.6a1 1 0 0 1-1.4 0l-2.5-2.5a1 1 0 0 1 1.4-1.4l1.8 1.8 4.9-4.9a1 1 0 0 1 1.4 0Z"
				/>
			{:else if name === 'view_column'}
				<rect x="3" y="4" width="18" height="16" rx="2" /><path
					d="M9 4v16M15 4v16"
				/>
			{:else if name === 'arrow_right' || name === 'arrow_forward'}
				<path d="M4 12h16m-6-6 6 6-6 6" />
			{:else if name === 'arrow_back'}
				<path d="M20 12H4m6-6-6 6 6 6" />
			{:else if name === 'arrow_up_down' || name === 'swap_vert'}
				<path d="M7 20V4m-4 4 4-4 4 4M17 4v16m-4-4 4 4 4-4" />
			{:else if name === 'drag_indicator'}
				{#each [6, 12, 18] as y}<circle
						cx="9"
						cy={y}
						r="1"
						fill="currentColor"
					/><circle cx="15" cy={y} r="1" fill="currentColor" />{/each}
			{:else if name === 'more_vert'}
				{#each [5, 12, 19] as y}<circle
						cx="12"
						cy={y}
						r="1"
						fill="currentColor"
					/>{/each}
			{:else if name === 'radio_button_unchecked'}
				<circle cx="12" cy="12" r="9" />
			{:else if name === 'check_box'}
				<rect x="3" y="3" width="18" height="18" rx="2" /><path
					d="m7 12 3 3 7-7"
				/>
			{:else if name === 'auto_fix_high'}
				<path
					d="m4 20 16-16M13 5V2m-3 6H7m11 6h4m-4 4v4M4 9l2 2m10-9 4 4-15 15-4-4Z"
				/>
			{:else if name === 'balance'}
				<path d="M12 3v18M7 21h10M3 7h18M6 7l-4 8h8L6 7Zm12 0-4 8h8l-4-8Z" />
			{:else if name === 'fitness_center'}
				<path d="M4 7v10m4-13v16m8-16v16m4-13v10M8 12h8M2 12h2m16 0h2" />
			{:else if name === 'expand' || name === 'compress'}
				<path
					d={name === 'expand'
						? 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4'
						: 'M12 3v7m-4-4 4 4 4-4M12 21v-7m-4 4 4-4 4 4'}
				/>
			{:else if name === 'format_strikethrough'}
				<path
					d="M4 12h16M7 8c0-2.8 2.2-4 5-4s4.5 1.3 5 3M7 16c.4 2.5 2.5 4 5 4 3 0 5-1.4 5-4"
				/>
			{:else if name === 'rule'}
				<path d="m3 6 2 2 4-4m3 2h9M4 15l5 5m0-5-5 5m8-3h9" />
			{:else if name === 'handshake'}
				<path
					d="m2 9 5-5 4 2 4-2 7 6-3 5-2 1-4 4-8-6Z M7 4l5 4-3 3 2 2 4-3 4 5"
				/>
			{:else if name === 'ink_eraser'}
				<path
					d="m3 15 10-10a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3L12 20H8Z M7 11l9 9M12 20h9"
				/>
			{:else if name === 'palette'}
				<path
					d="M12 3a9 9 0 0 0 0 18h2a2 2 0 0 0 1-3.7c-.8-.5-.5-1.8.5-1.8H17a4 4 0 0 0 4-4 9 9 0 0 0-9-8.5Z"
				/>
				{#each [[7, 10], [10, 6], [15, 7], [18, 11]] as point}<circle
						cx={point[0]}
						cy={point[1]}
						r=".8"
						fill="currentColor"
					/>{/each}
			{:else if name === 'pin'}
				<path d="M8 3h8l-1 6 3 4v2H6v-2l3-4Z M12 15v7" />
			{:else if name === 'skip_previous' || name === 'skip_next'}
				<path
					d={name === 'skip_previous'
						? 'M5 4v16M19 4 8 12l11 8Z'
						: 'M19 4v16M5 4l11 8-11 8Z'}
				/>
			{:else if name === 'pause'}
				<path d="M8 5v14M16 5v14" stroke-width="3" />
			{:else if name === 'conveyor_belt'}
				<rect x="2" y="9" width="20" height="7" rx="3.5" /><circle
					cx="6"
					cy="12.5"
					r="1"
				/><circle cx="18" cy="12.5" r="1" /><path d="M8 5h8" />
			{:else if name === 'psychology'}
				<path
					d="M12 5c-4-5-9-1-7 3-4 2-3 7 0 8-1 4 5 6 7 2 2 4 8 2 7-2 3-1 4-6 0-8 2-4-3-8-7-3Zm0 0v13M5 8l3 2m-3 6 3-2m11-6-3 2m3 6-3-2"
				/>
			{:else if name === 'group_work'}
				<circle cx="12" cy="6" r="3" /><circle cx="6" cy="17" r="3" /><circle
					cx="18"
					cy="17"
					r="3"
				/>
			{:else if name === 'question_mark'}
				<path d="M8 8a4 4 0 1 1 7 2.6c-2 1.7-3 2.4-3 4.4" /><circle
					cx="12"
					cy="19"
					r=".8"
					fill="currentColor"
				/>
			{:else}
				<!-- A visible neutral fallback is preferable to a blank button. -->
				<g data-missing-glyph={name}
					><circle cx="12" cy="12" r="9" /><path d="M12 8v4" /><circle
						cx="12"
						cy="16"
						r=".8"
						fill="currentColor"
					/></g
				>
			{/if}
		</svg>
	{/if}
</span>

<style>
	.app-glyph {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		vertical-align: middle;
		flex: none;
		line-height: 1;
	}
	.app-glyph :global(.mg2-icon) {
		-webkit-mask: var(--mg2-icon-image) center / contain no-repeat;
		mask: var(--mg2-icon-image) center / contain no-repeat;
	}
	svg {
		display: block;
		flex: none;
	}
</style>
