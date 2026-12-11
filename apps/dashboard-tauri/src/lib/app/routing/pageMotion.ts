export type Direction = 'forward' | 'back';

/** Move only page content. The persistent dock stays anchored. */
export class PageMotion {
	private snapshot?: HTMLElement;
	private animations: Animation[] = [];
	private canvas?: HTMLElement;
	private frame?: HTMLElement;
	private host?: HTMLElement;
	private direction: Direction = 'forward';
	private axis: 'X' | 'Y' = 'X';
	finish() {
		this.animations.forEach((animation) => animation.cancel());
		this.animations = [];
		this.snapshot?.remove();
		this.snapshot = undefined;
		this.frame?.style.removeProperty('--live-visibility');
		if (this.canvas) {
			this.canvas.style.removeProperty('z-index');
			this.canvas.style.removeProperty('will-change');
		}
		if (this.host) this.host.style.removeProperty('z-index');
	}
	prepare(
		canvas: HTMLElement | undefined,
		host: HTMLElement | undefined,
		direction: Direction,
		axis: 'X' | 'Y' = 'X',
	) {
		this.finish();
		if (
			!canvas ||
			!host ||
			matchMedia('(prefers-reduced-motion: reduce)').matches
		)
			return;
		this.frame = canvas.parentElement!;
		this.host = host;
		this.direction = direction;
		this.axis = axis;
		const snapshot = canvas.cloneNode(true) as HTMLElement;
		snapshot.inert = true;
		snapshot.setAttribute('aria-hidden', 'true');
		const original = [canvas, ...canvas.querySelectorAll<HTMLElement>('*')];
		const copies = [snapshot, ...snapshot.querySelectorAll<HTMLElement>('*')];
		for (const element of copies) {
			for (const name of [
				'id',
				'data-figma-node',
				'data-layout-role',
				'data-frame',
				'data-design-name',
			])
				element.removeAttribute(name);
			if (element instanceof HTMLInputElement && element.name)
				element.name = `transition:${element.name}`;
		}
		snapshot.style.visibility = 'visible';
		snapshot.style.transform = 'translateX(0)';
		host.style.zIndex = direction === 'back' ? '3' : '1';
		host.append(snapshot);
		copies.forEach((copy, index) => {
			const source = original[index];
			if (source.scrollTop || source.scrollLeft) {
				copy.scrollTop = source.scrollTop;
				copy.scrollLeft = source.scrollLeft;
			}
			if (
				copy instanceof HTMLInputElement &&
				source instanceof HTMLInputElement
			) {
				if (source.type !== 'file') copy.value = source.value;
				copy.checked = source.checked;
			} else if (
				copy instanceof HTMLTextAreaElement &&
				source instanceof HTMLTextAreaElement
			) {
				copy.value = source.value;
			}
		});
		this.snapshot = snapshot;
		this.frame.style.setProperty('--live-visibility', 'hidden');
	}
	play(canvas: HTMLElement | undefined) {
		if (!this.snapshot || !canvas) {
			this.finish();
			return;
		}
		this.canvas = canvas;
		canvas.style.zIndex = '2';
		canvas.style.willChange = 'transform';
		const backward = this.direction === 'back';
		const translate = (offset: number) => `translate${this.axis}(${offset}%)`;
		const beneath = this.axis === 'Y' ? 0 : -25;
		const options: KeyframeAnimationOptions = {
			duration: 170,
			easing: 'cubic-bezier(.2,.8,.2,1)',
			fill: 'both',
		};
		this.animations = [
			canvas.animate(
				[
					{ transform: translate(backward ? beneath : 100) },
					{ transform: translate(0) },
				],
				options,
			),
			this.snapshot.animate(
				[
					{ transform: translate(0) },
					{ transform: translate(backward ? 100 : beneath) },
				],
				options,
			),
		];
		this.frame!.dataset.navigationDirection = this.direction;
		this.frame!.dataset.navigationAxis = this.axis.toLowerCase();
		this.frame?.style.removeProperty('--live-visibility');
		const current = this.animations;
		void Promise.all(current.map((animation) => animation.finished))
			.then(() => {
				if (this.animations === current) this.finish();
			})
			.catch(() => {});
	}
}
