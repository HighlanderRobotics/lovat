/** Durable, account-partitioned frontend drafts. This never stores tokens or API keys. */
export function loadDraft<T>(
	partition: string,
	feature: string,
	fallback: T,
): T {
	try {
		if (typeof localStorage === 'undefined') return fallback;
		const item = JSON.parse(
			localStorage.getItem(`lovat-draft:1:${partition}:${feature}`) ?? 'null',
		);
		return item?.version === 1 ? (item.value as T) : fallback;
	} catch {
		return fallback;
	}
}
export function saveDraft(
	partition: string,
	feature: string,
	value: unknown,
): string | null {
	try {
		if (typeof localStorage === 'undefined') return null;
		localStorage.setItem(
			`lovat-draft:1:${partition}:${feature}`,
			JSON.stringify({ version: 1, value }),
		);
		return null;
	} catch {
		return 'Changes are kept in this session, but could not be saved on this device.';
	}
}
export function downloadText(
	name: string,
	text: string,
	type = 'application/json',
) {
	const url = URL.createObjectURL(new Blob([text], { type }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = name;
	anchor.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csvCell(value: unknown): string {
	let text = String(value ?? '');
	if (/^\s*[=+@\-]|^[\t\r\n]/.test(text)) text = "'" + text;
	return '"' + text.replaceAll('"', '""') + '"';
}
