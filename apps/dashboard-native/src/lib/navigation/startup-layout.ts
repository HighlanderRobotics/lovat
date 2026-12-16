// The iOS launch storyboard and Expo Android launch screen are centered in
// the window; the React loading state is hosted inside the safe-area view.
export const splashWordmark = { width: 248, aspectRatio: 617 / 200 };

export function launchLogoOffset(insets: { top: number; bottom: number; left: number; right: number }) {
  return { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 };
}

// Layout is reported before pixels have necessarily been presented. Give
// the replacement view a full frame before removing the native cover.
export function afterLaunchPaint(
  ready: () => void,
  frame: (callback: () => void) => number,
  cancel: (handle: number) => void,
) {
  let first: number | undefined;
  let second: number | undefined;
  first = frame(() => {
    first = undefined;
    second = frame(() => { second = undefined; ready(); });
  });
  return () => {
    if (first !== undefined) cancel(first);
    if (second !== undefined) cancel(second);
  };
}
