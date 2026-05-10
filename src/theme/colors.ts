export const colors = {
  background: "#FFF8E8",
  surface: "#FFFFFF",
  text: "#252016",
  muted: "#6F6656",
  border: "#E9DDC6",
  mint: "#C8F1D6",
  mintInk: "#19452A",
  sun: "#FFE08A",
  sunInk: "#5A3900",
  sky: "#BFE6FF",
  skyInk: "#173C55",
  rose: "#FFC6C7",
  roseInk: "#5C2025"
} as const;

export type ColorName = keyof typeof colors;
