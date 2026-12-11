/** Keep section and alliance transitions consistent with the device preference. */
export const motionDuration = (milliseconds: number) =>
	typeof matchMedia !== 'undefined' &&
	matchMedia('(prefers-reduced-motion: reduce)').matches
		? 0
		: milliseconds;
