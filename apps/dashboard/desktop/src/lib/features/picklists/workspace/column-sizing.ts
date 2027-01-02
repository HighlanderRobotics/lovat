/** Keep non-note columns at intrinsic width; share only spare space among open notes. */
export function fitNoteColumns(wrapper: HTMLElement) {
	let frame = 0;
	let current = '';
	const table = wrapper.querySelector('table');
	const header = table?.tHead;
	if (!header) return;
	const headers = () => Array.from(header.querySelectorAll('th'));
	const resize = () => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() => {
			const cells = headers();
			const notes = cells.filter(
				(cell) =>
					cell.classList.contains('note-col') &&
					!cell.classList.contains('minimized-column'),
			);
			const otherWidth = cells
				.filter((cell) => !notes.includes(cell))
				.reduce((sum, cell) => sum + cell.offsetWidth, 0);
			const minimum = wrapper.closest('.inspecting') ? 260 : 320;
			const next =
				notes.length > 0
					? Math.max(
							minimum,
							Math.floor((wrapper.clientWidth - otherWidth) / notes.length),
						) + 'px'
					: '';
			if (current === next) return;
			current = next;
			if (next) wrapper.style.setProperty('--note-width', next);
			else wrapper.style.removeProperty('--note-width');
		});
	};
	const observer = new ResizeObserver(resize);
	const observe = () => {
		observer.disconnect();
		observer.observe(wrapper);
		for (const cell of headers()) observer.observe(cell);
		resize();
	};
	const mutations = new MutationObserver(observe);
	mutations.observe(header, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['class'],
	});
	// The inspector changes the minimum even if the viewport itself does not resize.
	const parent = wrapper.parentElement;
	if (parent)
		mutations.observe(parent, { attributes: true, attributeFilter: ['class'] });
	observe();
	return {
		destroy() {
			cancelAnimationFrame(frame);
			observer.disconnect();
			mutations.disconnect();
			wrapper.style.removeProperty('--note-width');
		},
	};
}
