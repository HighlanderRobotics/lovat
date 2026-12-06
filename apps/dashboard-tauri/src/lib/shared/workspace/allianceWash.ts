let owner: object | undefined;
/** Paint the document as well as the app viewport, including native safe areas. */
export function allianceWash(
	_node: HTMLElement,
	alliance: 'red' | 'blue' | undefined,
) {
	const token = {};
	function update(value: 'red' | 'blue' | undefined) {
		owner = token;
		if (value) document.documentElement.dataset.alliance = value;
		else delete document.documentElement.dataset.alliance;
	}
	update(alliance);
	return {
		update,
		destroy() {
			if (owner === token) {
				delete document.documentElement.dataset.alliance;
				owner = undefined;
			}
		},
	};
}
