export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatCount(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString("en-US");
}

// For ratios like "12.4x", where formatCount's integer rounding for n < 1000
// would collapse small multiples (e.g. 0.03) down to a misleading "0".
export function formatMultiple(n: number): string {
  if (n < 0.01) return "<0.01";
  if (n < 1000) return (Math.round(n * 100) / 100).toString();
  return formatCount(n);
}

const HERO_UNITS: [number, string][] = [
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "K"],
];

export interface HeroAbbreviation {
  digits: string;
  unit: string;
}

// Truncates (never rounds up) to the largest unit under 1000, e.g. 88,831,614
// -> "88" + "M". A floor reads as "at least this many", which suits a headline
// number sitting right above its own exact figure. From a billion up, a bare
// integer loses too much (e.g. "1B" hides the gap between 1.0B and 1.9B), so
// those keep one decimal instead: "1.2B". K and M never show decimals.
export function formatHeroAbbreviation(n: number): HeroAbbreviation {
  const safe = Math.max(0, n);
  for (const [magnitude, unit] of HERO_UNITS) {
    if (safe >= magnitude) {
      const scaled = safe / magnitude;
      const digits =
        magnitude >= 1e9
          ? (Math.floor(scaled * 10) / 10).toFixed(1)
          : String(Math.floor(scaled));
      return { digits, unit };
    }
  }
  return { digits: String(Math.round(safe)), unit: "" };
}
