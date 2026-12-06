let owner: object | undefined;
/** Paint the document as well as the app viewport, including native safe areas. */
export function allianceWash(
	_node: HTMLElement,
	alliance: 'red' | 'blue' | undefined,
) {
	const token = {};
	let previous: typeof alliance;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function update(value: 'red' | 'blue' | undefined) {
		owner = token;
		const root = document.documentElement;
		if (value && previous && value !== previous) {
			clearTimeout(timer);
			root.dataset.allianceTransition = value === 'red' ? 'reverse' : 'forward';
			timer = setTimeout(() => {
				if (owner === token) delete root.dataset.allianceTransition;
			}, 360);
		}
		if (value) root.dataset.alliance = value;
		else {
			delete root.dataset.alliance;
			delete root.dataset.allianceTransition;
		}
		previous = value;
	}
	update(alliance);
	return {
		update,
		destroy() {
			clearTimeout(timer);
			if (owner === token) {
				delete document.documentElement.dataset.alliance;
				delete document.documentElement.dataset.allianceTransition;
				owner = undefined;
			}
		},
	};
}
