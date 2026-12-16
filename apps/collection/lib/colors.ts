import { v2Tokens } from "@highlanderrobotics/magnolia-tokens/v2";

// Collection uses Magnolia's dark, comfortable appearance on every screen.
export const palette = v2Tokens.color.dark;
export const sizes = v2Tokens.density.comfortable;
export const radii = v2Tokens.scale;

export type ColorSet = {
  default: string;
  hover: string;
  faded: string;
};

// Keep the existing semantic names so field artwork and report UI share the
// same palette without changing any scouting or alliance semantics.
export const colors = {
  victoryPurple: {
    default: palette["color/bg/accent-strong"],
    hover: palette["color/bg/primary-hover"],
    faded: palette["color/bg/accent-subtle"],
  },
  gray: {
    default: palette["color/bg/control"],
    hover: palette["color/bg/control-hover"],
    faded: palette["color/bg/disabled"],
  },
  danger: {
    default: palette["color/fg/danger"],
    hover: palette["color/bg/danger-hover"],
    faded: palette["color/bg/danger-subtle"],
  },
  secondaryContainer: { default: palette["color/bg/raised"] },
  background: { default: palette["color/bg/canvas"] },
  onBackground: { default: palette["color/fg/primary"] },
  body: { default: palette["color/fg/secondary"] },
} as const satisfies Record<string, Partial<ColorSet>>;
