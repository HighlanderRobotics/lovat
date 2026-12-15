// The iOS launch storyboard and Expo Android launch screen are centered in
// the window; the React loading state is hosted inside the safe-area view.
export const splashWordmark = { width: 248, aspectRatio: 617 / 200 };

export function launchLogoOffset(insets: { top: number; bottom: number; left: number; right: number }) {
  return { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 };
}
