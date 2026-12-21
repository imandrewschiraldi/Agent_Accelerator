type Rgb = { r: number; g: number; b: number };
type Hsl = { h: number; s: number; l: number };

function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.min(100, Math.max(0, s)) / 100;
  const ll = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

type HslOffset = { dh: number; ds: number; dl: number };

function shift(base: Hsl, offset: HslOffset): Rgb {
  return hslToRgb(base.h + offset.dh, base.s + offset.ds, base.l + offset.dl);
}

/** Every derived copper token's (ΔH, ΔS, ΔL) offset from the original
 *  --copper (#c66d35), measured once in HSL space from the hand-picked
 *  original palette in globals.css. Applying the same offsets to any other
 *  accent hue reproduces an analogous, consistent set of hi/dk/dim/gradient-
 *  line variants rather than a flat single-color reskin — and since the
 *  offsets are measured FROM the original copper, passing the original
 *  copper hex back in reproduces the original values exactly (see this
 *  file's test). */
const OFFSETS = {
  dim: { dh: 2.5, ds: -5.3, dl: -17.8 },
  metalHi: { dh: 2.4, ds: 28.5, dl: 10.8 },
  metalDk: { dh: -8.2, ds: 26.4, dl: -19.4 },
  dimMetalHi: { dh: 2.9, ds: -33.3, dl: 8.2 },
  dimMetalDk: { dh: 2.9, ds: -5.5, dl: -32.0 },
  line1: { dh: -1.5, ds: 42.2, dl: -37.3 },
  line2: { dh: 4.0, ds: -1.7, dl: 16.9 },
  line3: { dh: 0.3, ds: 3.8, dl: -8.4 },
} as const satisfies Record<string, HslOffset>;

export type BrandingColors = {
  copper: string;
  copperDim: string;
  copperGlow: string;
  copperMetal: string;
  copperMetalHi: string;
  copperMetalDk: string;
  copperDimMetalHi: string;
  copperDimMetalDk: string;
  copperLine1: string;
  copperLine2: string;
  copperLine3: string;
  // Degrees to rotate the ORIGINAL copper-gradient heading PNGs
  // (public/headings/*.png) by, via CSS `filter: hue-rotate()`, so a
  // branded manager's page-title wordmarks shift to their accent hue
  // without replacing the images themselves — same hand-picked PNGs,
  // same bevel/shading baked into their pixels, just hue-shifted. 0 for
  // the unbranded case (see BASE_COPPER_HEX below), so an unbranded
  // viewer's images are untouched pixel-for-pixel.
  headingHueRotate: number;
};

// The exact hex the heading PNGs were originally sampled from (see
// PageHeading.tsx) — the zero point every hue-rotate below is measured
// against, so passing this hex back in yields headingHueRotate: 0.
const BASE_COPPER_HEX = "#c66d35";

/** Derives the full copper/metal/gradient-line token palette (see
 *  globals.css's --copper* variables) from a single admin-picked accent
 *  hex. Returns null for anything that isn't a plain 6-digit hex color. */
export function deriveBrandingColors(accentHex: string): BrandingColors | null {
  const rgb = hexToRgb(accentHex);
  if (!rgb) return null;
  const hsl = rgbToHsl(rgb);
  const baseRgb = hexToRgb(BASE_COPPER_HEX)!;
  const baseHsl = rgbToHsl(baseRgb);

  return {
    copper: rgbToHex(rgb),
    copperDim: rgbToHex(shift(hsl, OFFSETS.dim)),
    copperGlow: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.12)`,
    copperMetal: rgbToHex(rgb),
    copperMetalHi: rgbToHex(shift(hsl, OFFSETS.metalHi)),
    copperMetalDk: rgbToHex(shift(hsl, OFFSETS.metalDk)),
    copperDimMetalHi: rgbToHex(shift(hsl, OFFSETS.dimMetalHi)),
    copperDimMetalDk: rgbToHex(shift(hsl, OFFSETS.dimMetalDk)),
    copperLine1: rgbToHex(shift(hsl, OFFSETS.line1)),
    copperLine2: rgbToHex(shift(hsl, OFFSETS.line2)),
    copperLine3: rgbToHex(shift(hsl, OFFSETS.line3)),
    headingHueRotate: hsl.h - baseHsl.h,
  };
}

/** Maps a derived palette onto the exact CSS custom property names
 *  globals.css defines, for spreading into a React element's inline
 *  `style` — the override point lib/branding.ts's callers use to re-skin
 *  everything inside one wrapper without touching any individual
 *  component. */
export function brandingColorsToCssVars(colors: BrandingColors): Record<string, string> {
  return {
    "--copper": colors.copper,
    "--copper-dim": colors.copperDim,
    "--copper-glow": colors.copperGlow,
    "--copper-metal": colors.copperMetal,
    "--copper-metal-hi": colors.copperMetalHi,
    "--copper-metal-dk": colors.copperMetalDk,
    "--copper-dim-metal-hi": colors.copperDimMetalHi,
    "--copper-dim-metal-dk": colors.copperDimMetalDk,
    "--copper-line-1": colors.copperLine1,
    "--copper-line-2": colors.copperLine2,
    "--copper-line-3": colors.copperLine3,
    "--heading-hue-rotate": `${colors.headingHueRotate}deg`,
  };
}

/** True for a plain 6-digit hex color string ("#rrggbb") — the only shape
 *  accentColor is ever stored in or accepted from the admin panel. */
export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}
