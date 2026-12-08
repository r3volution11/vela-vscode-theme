#!/usr/bin/env node
// Builds themes/<id>-color-theme.json from Vela IRC's built-in theme files.
//
//   node scripts/build.mjs
//
// Reads Vela's theme JSON (comments allowed) from VELA_THEMES_DIR, or from the
// Vela IRC checkout next to this folder. Every workbench and syntax color is
// derived from the Vela theme: its surfaces, text, accent, nick palette and
// IRC colors. Text and syntax colors are then nudged, hue kept, until they
// meet the contrast targets below; scripts/contrast.mjs checks the result.
//
// No dependencies beyond Node 18+.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VELA_DIR =
  process.env.VELA_THEMES_DIR ||
  // A checkout of Vela IRC beside this one.
  path.join(ROOT, '..', 'Vela IRC', 'Packages', 'VelaKit', 'Sources', 'VelaTheme', 'BuiltInThemes');
const OUT_DIR = path.join(ROOT, 'themes');

// ---------------------------------------------------------------------------
// Variants
//
// Syntax roles pick a color from the Vela theme: `nick.N` is the Nth nick
// color, `irc.N` the mIRC color N, and anything else a key in `colors`.
// `{ from, hue }` also turns the hue (OKLCH degrees).
// The roles follow Material Palenight: keywords purple, functions blue,
// strings green, numbers orange, types yellow, tags and errors red,
// operators cyan. Orange is turned a little toward amber, and this/self has
// its own hue, so neither runs into the red.

const DARK_SYNTAX = {
  keyword: 'nick.8', // purple   #C792EA
  function: 'nick.6', // blue     #82AAFF
  string: 'nick.3', // green    #C3E88D
  number: { from: 'nick.1', hue: 10 }, // orange #F78C6C, toward amber
  type: 'nick.2', // yellow   #FFCB6B
  tag: 'status.error', // red      #FF5370
  error: 'status.error', // red      #FF5370
  operator: 'irc.11', // cyan     #89DDFF
  property: 'nick.11', // grey-blue #B2CCD6
  special: 'nick.10', // tan      #DDB585 (this, self)
  link: 'chat.link',
  code: 'chat.codeForeground',
  heading: 'accentText',
  quote: 'reply.foreground',
  inserted: 'status.success',
  deleted: 'status.error',
  changed: 'status.warning',
  comment: 'chat.secondaryForeground',
};

const LIGHT_SYNTAX = {
  keyword: 'nick.8', // #6A42D8
  function: 'nick.6', // #0277BD
  string: 'nick.3', // #537E1C
  number: { from: 'nick.1', hue: 10 }, // #C4501F, toward amber
  type: 'nick.2', // #9A6B00
  tag: 'status.error', // #E53935
  error: 'status.error', // #E53935
  operator: 'nick.5', // #00737C
  property: 'irc.2', // #283593 (the blue nick colors sit too close to functions)
  special: 'nick.10', // #C2185B
  link: 'chat.link',
  code: 'chat.codeForeground',
  heading: 'accentText',
  quote: 'reply.foreground',
  inserted: 'status.success',
  deleted: 'status.error',
  changed: 'status.warning',
  comment: 'chat.secondaryForeground',
};

// The high-contrast themes have their own nick palettes, chosen to stay
// distinct with color blindness, so they map by hue rather than by index.
const NIGHT_HC_SYNTAX = {
  keyword: 'nick.8', // lavender  #C9A7FF
  function: 'nick.4', // periwinkle #9DB9FF
  string: 'nick.2', // green     #3DDC97
  number: { from: 'nick.5', hue: 10 }, // orange #FF8A65, toward amber
  type: 'nick.3', // yellow    #F0E442
  tag: 'status.error', // red       #FF5370
  error: 'status.error', // red       #FF5370
  operator: 'irc.11', // cyan      #89DDFF
  property: 'nick.7', // grey      #D9E1EA
  special: 'nick.6', // pink      #E79FD0
  link: 'chat.link',
  code: 'chat.codeForeground',
  heading: 'accentText',
  quote: 'reply.foreground',
  inserted: 'status.success',
  deleted: 'status.error',
  changed: 'status.warning',
  comment: 'chat.secondaryForeground',
};

const DAY_HC_SYNTAX = {
  keyword: 'nick.8', // purple    #5B3FA0
  function: 'nick.4', // blue      #1E4CC8
  string: 'nick.2', // green     #006349
  number: 'nick.9', // orange    #7A3E00
  type: 'nick.3', // olive     #635600
  tag: 'nick.5', // red       #A8241C
  error: 'nick.5', // red       #A8241C
  operator: 'nick.1', // sky blue  #005C99 (Night HC's #56B4E9; teal sat too close to green)
  property: 'nick.7', // slate     #3A4452
  special: 'nick.6', // magenta   #893973
  link: 'chat.link',
  code: 'chat.codeForeground',
  heading: 'accentText',
  quote: 'reply.foreground',
  inserted: 'status.success',
  deleted: 'status.error',
  changed: 'status.warning',
  comment: 'chat.secondaryForeground',
};

export const VARIANTS = [
  { id: 'vela-night', label: 'Vela Night', kind: 'dark', syntax: DARK_SYNTAX },
  { id: 'vela-midnight', label: 'Vela Midnight', kind: 'dark', syntax: DARK_SYNTAX },
  { id: 'vela-twilight', label: 'Vela Twilight', kind: 'dark', syntax: DARK_SYNTAX },
  { id: 'vela-day', label: 'Vela Day', kind: 'light', syntax: LIGHT_SYNTAX },
  { id: 'vela-noon', label: 'Vela Noon', kind: 'light', syntax: LIGHT_SYNTAX },
  { id: 'vela-dawn', label: 'Vela Dawn', kind: 'light', syntax: LIGHT_SYNTAX },
  { id: 'vela-night-high-contrast', label: 'Vela Night High Contrast', kind: 'hcDark', syntax: NIGHT_HC_SYNTAX },
  { id: 'vela-day-high-contrast', label: 'Vela Day High Contrast', kind: 'hcLight', syntax: DAY_HC_SYNTAX },
];

// Contrast targets, the same ones Vela's app themes use for nick colors.
// Editor text is 7:1 (WCAG AAA); syntax colors, comments, line numbers and
// other secondary text, and UI text are 4.5:1 (AA). In the high-contrast
// themes everything is 7:1.
function targets(hc) {
  return {
    text: 7,
    syntax: hc ? 7 : 4.5,
    comment: hc ? 7 : 4.5,
    secondary: hc ? 7 : 4.5,
    ui: hc ? 7 : 4.5,
  };
}

// A little headroom over each target, so rounding in other tools never
// reports a pass as a fail.
const MARGIN = 0.02;

// ---------------------------------------------------------------------------
// Reading Vela's JSONC

export function stripJsonComments(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inString) {
      out += ch;
      if (ch === '\\') {
        out += next ?? '';
        i++;
      } else if (ch === '"') {
        inString = false;
      }
    } else if (ch === '"') {
      inString = true;
      out += ch;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      out += ch;
    }
  }
  // Trailing commas, outside strings.
  let result = '';
  inString = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      result += ch;
      if (ch === '\\') {
        result += out[i + 1] ?? '';
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') inString = true;
    if (ch === ',') {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === '}' || out[j] === ']') continue;
    }
    result += ch;
  }
  return result;
}

function readVelaTheme(id) {
  const file = path.join(VELA_DIR, `${id}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`Can't find ${file}. Set VELA_THEMES_DIR to Vela's BuiltInThemes folder.`);
  }
  return JSON.parse(stripJsonComments(fs.readFileSync(file, 'utf8')));
}

// ---------------------------------------------------------------------------
// Color math

const HEX = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i;

function parse(hex) {
  const m = HEX.exec(hex);
  if (!m) throw new Error(`Not a #RRGGBB or #RRGGBBAA color: ${hex}`);
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: m[2] ? parseInt(m[2], 16) / 255 : 1 };
}

const h2 = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0').toUpperCase();
const toHex = ({ r, g, b }) => `#${h2(r)}${h2(g)}${h2(b)}`;

/** The color without its alpha. */
const solid = (hex) => hex.slice(0, 7).toUpperCase();

/** The color with alpha `a` (0–1). */
function alpha(hex, a) {
  return `${solid(hex)}${h2(a * 255)}`;
}

/** Linear mix in sRGB: t = 0 is a, t = 1 is b. */
function mix(a, b, t) {
  const x = parse(a);
  const y = parse(b);
  return toHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
}

/** A translucent color composited over a solid background. */
function over(fg, bg) {
  const f = parse(fg);
  const b = parse(bg);
  return toHex({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a) });
}

const toLinear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function luminance(hex) {
  const { r, g, b } = parse(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrast(a, b) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// OKLCH, for changing lightness while keeping hue.
function toOklch(hex) {
  const { r, g, b } = parse(hex);
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, Bb), h: Math.atan2(Bb, A) };
}

function oklchToLinear(L, C, h) {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((v) => v >= -1e-7 && v <= 1 + 1e-7);

/** OKLCH to hex, reducing chroma (never hue) until it fits sRGB. */
function fromOklch(L, C, h) {
  let rgb = oklchToLinear(L, C, h);
  if (!inGamut(rgb)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear(L, mid, h))) lo = mid;
      else hi = mid;
    }
    rgb = oklchToLinear(L, lo, h);
  }
  const [r, g, b] = rgb.map((v) => fromLinear(Math.min(1, Math.max(0, v))));
  return toHex({ r, g, b });
}

/**
 * The color, made just light enough (on a dark background) or dark enough
 * (on a light one) to reach `min` contrast against `bg`. Hue is kept; chroma
 * only drops where sRGB runs out. Colors that already pass are unchanged.
 */
function tune(hex, bg, min) {
  const fg = solid(hex);
  const want = min + MARGIN;
  if (contrast(fg, bg) >= want) return fg;
  const lighten = contrast('#FFFFFF', bg) >= contrast('#000000', bg);
  const { L, C, h } = toOklch(fg);
  for (let i = 1; i <= 2000; i++) {
    const t = i / 2000;
    const out = fromOklch(lighten ? L + (1 - L) * t : L * (1 - t), C, h);
    if (contrast(out, bg) >= want) return out;
  }
  return lighten ? '#FFFFFF' : '#000000';
}

/** The color with its OKLCH hue turned by `degrees`, lightness kept. */
function rotateHue(hex, degrees) {
  if (!degrees) return solid(hex);
  const { L, C, h } = toOklch(hex);
  return fromOklch(L, C, h + (degrees * Math.PI) / 180);
}

/** Distance between two colors in OKLab (about 0.02 is just noticeable). */
export function deltaE(a, b) {
  const x = toOklch(a);
  const y = toOklch(b);
  return Math.hypot(
    x.L - y.L,
    x.C * Math.cos(x.h) - y.C * Math.cos(y.h),
    x.C * Math.sin(x.h) - y.C * Math.sin(y.h),
  );
}

/** Tune against several backgrounds at once: the hardest one decides. */
function tuneAll(hex, bgs, min) {
  let fg = solid(hex);
  for (let pass = 0; pass < 3; pass++) for (const bg of bgs) fg = tune(fg, bg, min);
  return fg;
}

// ---------------------------------------------------------------------------
// Theme

export function build(variant) {
  const vela = readVelaTheme(variant.id);
  const hc = variant.kind.startsWith('hc');
  const dark = variant.kind === 'dark' || variant.kind === 'hcDark';
  const need = targets(hc);

  const col = (key) => {
    const v = vela.colors?.[key];
    if (!v) throw new Error(`${variant.id}: missing colors["${key}"]`);
    return v.toUpperCase();
  };
  const nick = (i) => {
    const list = vela.nickColors ?? [];
    if (!list.length) throw new Error(`${variant.id}: no nickColors`);
    return list[i % list.length].toUpperCase();
  };
  const irc = (i) => vela.ircColors?.[String(i)]?.toUpperCase();
  // A source is a name ('nick.1', 'irc.11', 'status.error'), or
  // { from: name, hue: degrees } to turn its hue in OKLCH.
  const resolve = (src) => {
    if (typeof src === 'object') return rotateHue(resolve(src.from), src.hue ?? 0);
    const [kind, rest] = src.split(/\.(.*)/s);
    if (kind === 'nick') return nick(Number(rest));
    if (kind === 'irc') {
      const v = irc(Number(rest));
      if (!v) throw new Error(`${variant.id}: no ircColors["${rest}"]`);
      return v;
    }
    return col(src);
  };

  // Surfaces
  const bg = solid(col('chat.background'));
  const side = solid(col('sidebar.background'));
  const rail = solid(col('rail.background'));
  const title = solid(col('titleBar.background'));
  const widget = solid(col('popover.background'));
  const inputBg = solid(col('input.background'));
  const embed = solid(col('embed.background'));
  const activeSel = solid(col('sidebar.activeBackground'));
  const badgeBg = solid(col('sidebar.badgeBackground'));
  const secondaryButton = solid(col('button.secondaryBackground'));
  // Code surfaces (peek, sticky scroll, notebooks, the current line): a band
  // darker than the editor in the dark themes; the editor itself elsewhere,
  // set off by borders, so syntax contrast never drops below the editor's.
  const codeBg = dark && !hc ? solid(col('chat.codeBackground')) : bg;
  const inactiveSel = mix(activeSel, side, 0.45);

  // Lines
  const divider = solid(col('sidebar.border'));
  const windowBorder = solid(col('window.border'));
  const border = hc ? windowBorder : divider;
  const popBorder = solid(col('popover.border'));
  const inputBorder = solid(col('input.border'));
  const quoteBar = solid(col('reply.quoteBar'));
  const dayDivider = solid(col('chat.dayDivider'));

  // Accent
  const accent = solid(col('accent'));
  const accentFg = solid(col('accentForeground'));
  const buttonBg = solid(col('button.background'));
  const buttonFg = tune(col('button.foreground'), buttonBg, need.ui);
  const buttonHover = solid(col('button.hoverBackground'));
  const badgeHi = solid(col('sidebar.highlightBadgeBackground'));
  const badgeHiFg = tune(col('sidebar.highlightBadgeForeground'), badgeHi, need.ui);
  const self = solid(col('chat.selfNick'));
  const focus = solid(col('focusBorder'));
  const highlight = solid(col('sidebar.highlightForeground'));

  // Overlays, as Vela has them
  const hover = col('sidebar.hoverBackground');
  const selection = col('chat.selectionBackground');
  const findMatch = col('chat.findMatchBackground');
  const thumb = col('scrollbar.thumb');
  const thumbHover = col('scrollbar.thumbHover');
  const shadow = hc ? '#00000000' : dark ? '#0000004D' : alpha(col('window.foreground'), 0.16);

  // Status colors, raw (for fills) and as text on the common surfaces
  const success = solid(col('status.success'));
  const warning = solid(col('status.warning'));
  const errorRaw = solid(col('status.error'));
  const notice = solid(col('chat.notice'));
  const linkRaw = solid(col('chat.link'));
  const surfaces = [bg, side, widget, embed];
  const errorText = tuneAll(errorRaw, surfaces, need.ui);
  const warningText = tuneAll(warning, surfaces, need.ui);
  const successText = tuneAll(success, surfaces, need.ui);
  const infoText = tuneAll(linkRaw, surfaces, need.ui);
  const linkText = tuneAll(linkRaw, surfaces, need.ui);

  // Text
  const fg = tune(col('chat.foreground'), bg, need.text);
  const fgStrong = tune(col('titleBar.foreground'), bg, need.text);
  const fgActive = solid(col('sidebar.activeForeground'));
  const fg2 = tuneAll(col('chat.secondaryForeground'), [bg, side, widget, embed], need.secondary);
  const sideFg = tune(col('sidebar.foreground'), side, need.ui);
  const sideFg2 = tune(col('sidebar.secondaryForeground'), side, need.secondary);
  const sideHeader = tune(col('sidebar.headerForeground'), side, need.secondary);
  const railFg = tune(col('rail.foreground'), rail, need.secondary);
  const railActive = tune(fgActive, rail, need.ui);
  const titleFg = tune(col('titleBar.foreground'), title, need.ui);
  const titleFg2 = tune(col('titleBar.secondaryForeground'), title, need.secondary);
  const popFg = tuneAll(col('popover.foreground'), [widget, embed], need.ui);
  const inputFg = tune(col('input.foreground'), inputBg, need.ui);
  const placeholder = tune(col('input.placeholder'), inputBg, need.secondary);
  const activeFg = tuneAll(fgActive, [activeSel, inactiveSel], need.ui);
  const highlightText = tuneAll(highlight, [side, widget, bg], need.ui);
  const highlightOnSel = tune(highlight, activeSel, need.ui);
  const accentText = tuneAll(col('accentText'), [bg, side, widget], need.ui);
  const badgeFg = tune(col('sidebar.badgeForeground'), badgeBg, need.ui);
  const secondaryButtonHover = mix(secondaryButton, dark ? '#FFFFFF' : '#000000', 0.07);
  const secondaryButtonFg = tuneAll(col('button.secondaryForeground'), [secondaryButton, secondaryButtonHover], need.ui);
  const disabled = solid(col('sidebar.disconnectedForeground'));

  // Status bar: Vela's rail color. Debugging turns it the accent;
  // an empty window shows the selected-row color.
  const statusBg = rail;
  const statusFg = tune(col('sidebar.foreground'), statusBg, need.ui);
  const debugBg = tune(accent, accentFg, need.ui);
  const debugFg = tune(accentFg, debugBg, need.ui);
  const noFolderBg = activeSel;
  const noFolderFg = tune(fgActive, noFolderBg, need.ui);

  // Colored fills with text on them (status bar items, labels). Text is dark
  // on the dark themes' bright fills and light on the light themes' deep ones;
  // the fill, not the text, moves until the pair reaches the target. Hover
  // moves away from the text.
  const fill = (color, text) => {
    const hoverTo = contrast('#FFFFFF', text) >= contrast('#000000', text) ? '#FFFFFF' : '#000000';
    return {
      bg: tune(color, text, need.ui),
      hover: tune(mix(color, hoverTo, 0.12), text, need.ui),
      fg: text,
    };
  };
  const errorFill = fill(errorRaw, dark ? '#07151E' : '#FFFFFF');
  const warningFill = fill(warning, dark ? '#07151E' : '#1D2732');
  const offlineFill = fill(solid(col('sidebar.disconnectedForeground')), dark ? '#FFFFFF' : '#000000');

  // Editor
  const lineNumber = tune(col('sidebar.secondaryForeground'), bg, need.secondary);
  const lineNumberActive = tune(self, bg, need.secondary);
  const cursor = self;
  const inlayBg = dark && !hc ? codeBg : hc ? embed : side;
  const inlayFg = tune(col('chat.secondaryForeground'), inlayBg, need.secondary);
  const ghost = tune(col('chat.timestamp'), bg, need.secondary);

  // Syntax
  const S = {};
  for (const [role, src] of Object.entries(variant.syntax)) {
    S[role] = tuneAll(resolve(src), [bg, codeBg], role === 'comment' ? need.comment : need.syntax);
  }
  S.variable = fg;

  // Git and diff
  const gitBgs = [side, bg];
  const git = {
    added: tuneAll(success, gitBgs, need.ui),
    modified: tuneAll(warning, gitBgs, need.ui),
    deleted: tuneAll(errorRaw, gitBgs, need.ui),
    renamed: tuneAll(resolve(variant.syntax.operator), gitBgs, need.ui),
    untracked: tuneAll(mix(success, resolve(variant.syntax.operator), 0.35), gitBgs, need.ui),
    conflict: tuneAll(notice, gitBgs, need.ui),
    submodule: tuneAll(linkRaw, gitBgs, need.ui),
    ignored: tuneAll(disabled, gitBgs, need.secondary),
  };
  const insertedFill = success;
  const removedFill = errorRaw;
  const fillA = dark ? 0.14 : 0.16;

  // Terminal: mIRC colors map onto the ANSI 16 (2 navy is blue, 5 maroon is
  // red, 7 orange is yellow, 10 teal is cyan, 14 grey is bright black...).
  // Vela's maroon (5) reads as brown, so red uses Vela's red (4) and bright
  // red a lighter one.
  const ansiFallback = {
    0: fgActive, 1: dark ? windowBorder : '#263238', 2: S.function, 3: S.string, 4: S.error,
    5: S.tag, 6: S.keyword, 7: S.number, 8: S.type, 9: S.inserted, 10: S.operator,
    11: S.operator, 12: S.function, 13: S.special, 14: S.comment, 15: fg,
  };
  const ircOr = (i) => irc(i) ?? ansiFallback[i];
  const ansi = {
    Black: ircOr(1),
    Red: ircOr(4),
    Green: ircOr(3),
    Yellow: ircOr(7),
    Blue: ircOr(2),
    Magenta: ircOr(6),
    Cyan: ircOr(10),
    White: ircOr(15),
    BrightBlack: ircOr(14),
    BrightRed: mix(ircOr(4), '#FFFFFF', 0.25),
    BrightGreen: ircOr(9),
    BrightYellow: ircOr(8),
    BrightBlue: ircOr(12),
    BrightMagenta: ircOr(13),
    BrightCyan: ircOr(11),
    BrightWhite: ircOr(0),
  };

  // Brackets, in Palenight's order of hues
  const brackets = [S.type, S.keyword, S.function, S.string, S.number, S.special];

  const c = {};

  // ---- Contrast (high contrast only) -------------------------------------
  if (hc) {
    c.contrastBorder = windowBorder;
    c.contrastActiveBorder = accent;
  }

  // ---- Base ----------------------------------------------------------------
  Object.assign(c, {
    focusBorder: focus,
    foreground: fg,
    disabledForeground: disabled,
    descriptionForeground: fg2,
    errorForeground: errorText,
    'icon.foreground': sideFg,
    'widget.border': hc ? windowBorder : popBorder,
    'widget.shadow': shadow,
    'selection.background': alpha(accent, 0.4),
    'sash.hoverBorder': accent,
    'window.activeBorder': hc ? windowBorder : windowBorder,
    'window.inactiveBorder': windowBorder,
    'textBlockQuote.background': embed,
    'textBlockQuote.border': quoteBar,
    'textCodeBlock.background': codeBg === bg ? side : codeBg,
    'textLink.foreground': linkText,
    'textLink.activeForeground': tuneAll(mix(linkRaw, dark ? '#FFFFFF' : '#000000', 0.25), surfaces, need.ui),
    'textPreformat.foreground': tuneAll(col('chat.codeForeground'), surfaces.map((s) => over(alpha(fg, 0.08), s)), need.ui),
    'textPreformat.background': alpha(fg, 0.08),
    'textSeparator.foreground': quoteBar,
    'toolbar.hoverBackground': hover,
    'toolbar.activeBackground': alpha(col('sidebar.foreground'), 0.16),
    'actionBar.toggledBackground': alpha(accent, 0.22),
  });

  // ---- Buttons, checkboxes, dropdowns, inputs -------------------------------
  Object.assign(c, {
    'button.background': buttonBg,
    'button.foreground': buttonFg,
    'button.hoverBackground': buttonHover,
    'button.separator': alpha(buttonFg, 0.4),
    'button.secondaryBackground': secondaryButton,
    'button.secondaryForeground': secondaryButtonFg,
    'button.secondaryHoverBackground': secondaryButtonHover,
    'checkbox.background': inputBg,
    'checkbox.foreground': inputFg,
    'checkbox.border': inputBorder,
    'checkbox.selectBackground': inputBg,
    'checkbox.selectBorder': accent,
    'radio.activeForeground': buttonFg,
    'radio.activeBackground': buttonBg,
    'radio.activeBorder': accent,
    'radio.inactiveForeground': inputFg,
    'radio.inactiveBorder': inputBorder,
    'radio.inactiveHoverBackground': hover,
    'dropdown.background': inputBg,
    'dropdown.listBackground': widget,
    'dropdown.border': inputBorder,
    'dropdown.foreground': inputFg,
    'input.background': inputBg,
    'input.border': inputBorder,
    'input.foreground': inputFg,
    'input.placeholderForeground': placeholder,
    'inputOption.activeBackground': alpha(accent, 0.25),
    'inputOption.activeBorder': accent,
    'inputOption.activeForeground': tune(fgActive, over(alpha(accent, 0.25), inputBg), need.ui),
    'inputOption.hoverBackground': hover,
    'inputValidation.errorBackground': widget,
    'inputValidation.errorForeground': tune(errorRaw, widget, need.ui),
    'inputValidation.errorBorder': errorRaw,
    'inputValidation.warningBackground': widget,
    'inputValidation.warningForeground': tune(warning, widget, need.ui),
    'inputValidation.warningBorder': warning,
    'inputValidation.infoBackground': widget,
    'inputValidation.infoForeground': tune(linkRaw, widget, need.ui),
    'inputValidation.infoBorder': accent,
  });

  // ---- Scrollbars, badges, progress ----------------------------------------
  Object.assign(c, {
    'scrollbar.shadow': shadow,
    'scrollbarSlider.background': thumb,
    'scrollbarSlider.hoverBackground': thumbHover,
    'scrollbarSlider.activeBackground': alpha(accent, 0.45),
    'badge.background': badgeBg,
    'badge.foreground': badgeFg,
    'progressBar.background': accent,
  });

  // ---- Lists and trees ---------------------------------------------------------
  Object.assign(c, {
    'list.activeSelectionBackground': activeSel,
    'list.activeSelectionForeground': activeFg,
    'list.activeSelectionIconForeground': activeFg,
    'list.inactiveSelectionBackground': inactiveSel,
    'list.inactiveSelectionForeground': activeFg,
    'list.inactiveSelectionIconForeground': activeFg,
    'list.focusBackground': activeSel,
    'list.focusForeground': activeFg,
    'list.focusOutline': hc ? accent : alpha(accent, 0.6),
    'list.focusAndSelectionOutline': accent,
    'list.inactiveFocusBackground': inactiveSel,
    'list.inactiveFocusOutline': hc ? windowBorder : alpha(accent, 0.3),
    'list.hoverBackground': hover,
    'list.hoverForeground': hc ? sideFg : tune(sideFg, over(hover, side), need.ui),
    'list.highlightForeground': highlightText,
    'list.focusHighlightForeground': highlightOnSel,
    'list.dropBackground': alpha(accent, 0.18),
    'list.dropBetweenBackground': accent,
    'list.invalidItemForeground': tune(errorRaw, side, need.ui),
    'list.errorForeground': tune(errorRaw, side, need.ui),
    'list.warningForeground': tune(warning, side, need.ui),
    'list.deemphasizedForeground': sideFg2,
    'list.filterMatchBackground': findMatch,
    'list.filterMatchBorder': hc ? warning : alpha(warning, 0.5),
    'listFilterWidget.background': widget,
    'listFilterWidget.outline': accent,
    'listFilterWidget.noMatchesOutline': errorRaw,
    'listFilterWidget.shadow': shadow,
    'tree.indentGuidesStroke': quoteBar,
    'tree.inactiveIndentGuidesStroke': alpha(quoteBar, 0.5),
    'tree.tableColumnsBorder': alpha(quoteBar, 0.5),
    'tree.tableOddRowsBackground': alpha(col('sidebar.foreground'), 0.04),
  });

  // ---- Activity bar ------------------------------------------------------------
  Object.assign(c, {
    'activityBar.background': rail,
    'activityBar.foreground': railActive,
    'activityBar.inactiveForeground': railFg,
    'activityBar.border': hc ? windowBorder : divider,
    'activityBar.activeBorder': accent,
    'activityBar.activeBackground': hc ? '#00000000' : alpha(accent, 0.08),
    'activityBar.activeFocusBorder': accent,
    'activityBar.dropBorder': accent,
    'activityBarBadge.background': badgeHi,
    'activityBarBadge.foreground': badgeHiFg,
    'activityBarTop.foreground': tune(fgActive, side, need.ui),
    'activityBarTop.inactiveForeground': tune(col('rail.foreground'), side, need.secondary),
    'activityBarTop.activeBorder': accent,
    'activityBarTop.dropBorder': accent,
    'profileBadge.background': badgeBg,
    'profileBadge.foreground': badgeFg,
  });

  // ---- Side bar -------------------------------------------------------------------
  Object.assign(c, {
    'sideBar.background': side,
    'sideBar.foreground': sideFg,
    'sideBar.border': border,
    'sideBar.dropBackground': alpha(accent, 0.14),
    'sideBarTitle.foreground': sideHeader,
    'sideBarTitle.background': side,
    'sideBarSectionHeader.background': side,
    'sideBarSectionHeader.foreground': sideHeader,
    'sideBarSectionHeader.border': hc ? windowBorder : divider,
    'sideBarActivityBarTop.border': hc ? windowBorder : divider,
    'sideBarStickyScroll.background': side,
    'sideBarStickyScroll.border': hc ? windowBorder : divider,
    'sideBarStickyScroll.shadow': shadow,
  });

  // ---- Minimap ---------------------------------------------------------------------
  Object.assign(c, {
    'minimap.background': bg,
    'minimap.findMatchHighlight': alpha(warning, 0.7),
    'minimap.selectionHighlight': alpha(accent, 0.5),
    'minimap.selectionOccurrenceHighlight': alpha(accent, 0.3),
    'minimap.errorHighlight': alpha(errorRaw, 0.8),
    'minimap.warningHighlight': alpha(warning, 0.8),
    'minimap.infoHighlight': alpha(linkRaw, 0.8),
    'minimap.foregroundOpacity': '#000000E6',
    'minimapSlider.background': thumb,
    'minimapSlider.hoverBackground': thumbHover,
    'minimapSlider.activeBackground': alpha(accent, 0.35),
    'minimapGutter.addedBackground': git.added,
    'minimapGutter.modifiedBackground': git.modified,
    'minimapGutter.deletedBackground': git.deleted,
  });

  // ---- Editor groups and tabs ----------------------------------------------------------
  const tabInactiveFg = tune(col('sidebar.secondaryForeground'), side, need.secondary);
  const tabActiveFg = tune(col('titleBar.foreground'), bg, need.ui);
  Object.assign(c, {
    'editorGroup.border': border,
    'editorGroup.dropBackground': alpha(accent, 0.14),
    'editorGroup.dropIntoPromptBackground': widget,
    'editorGroup.dropIntoPromptForeground': popFg,
    'editorGroup.dropIntoPromptBorder': popBorder,
    'editorGroup.emptyBackground': bg,
    'editorGroup.focusedEmptyBorder': accent,
    'editorGroupHeader.tabsBackground': side,
    'editorGroupHeader.tabsBorder': hc ? windowBorder : divider,
    'editorGroupHeader.noTabsBackground': bg,
    'editorGroupHeader.border': hc ? windowBorder : divider,
    'editorPane.background': bg,
    'sideBySideEditor.horizontalBorder': border,
    'sideBySideEditor.verticalBorder': border,
    'tab.activeBackground': bg,
    'tab.activeForeground': tabActiveFg,
    'tab.activeBorder': bg,
    'tab.activeBorderTop': accent,
    'tab.activeModifiedBorder': accent,
    'tab.unfocusedActiveBackground': bg,
    'tab.unfocusedActiveForeground': tune(col('sidebar.foreground'), bg, need.ui),
    'tab.unfocusedActiveBorder': bg,
    'tab.unfocusedActiveBorderTop': hc ? windowBorder : alpha(accent, 0.45),
    'tab.unfocusedActiveModifiedBorder': alpha(accent, 0.6),
    'tab.inactiveBackground': side,
    'tab.inactiveForeground': tabInactiveFg,
    'tab.inactiveModifiedBorder': alpha(accent, 0.5),
    'tab.unfocusedInactiveBackground': side,
    'tab.unfocusedInactiveForeground': tabInactiveFg,
    'tab.unfocusedInactiveModifiedBorder': alpha(accent, 0.35),
    'tab.hoverBackground': over(hover, side),
    'tab.hoverForeground': tune(col('sidebar.foreground'), over(hover, side), need.ui),
    'tab.unfocusedHoverBackground': over(hover, side),
    'tab.unfocusedHoverForeground': tune(col('sidebar.foreground'), over(hover, side), need.ui),
    'tab.hoverBorder': hc ? accent : alpha(accent, 0.4),
    'tab.selectedBackground': bg,
    'tab.selectedForeground': tabActiveFg,
    'tab.selectedBorderTop': accent,
    'tab.border': hc ? windowBorder : divider,
    'tab.lastPinnedBorder': quoteBar,
    'tab.dragAndDropBorder': accent,
  });

  // ---- Editor ------------------------------------------------------------------------
  Object.assign(c, {
    'editor.background': bg,
    'editor.foreground': fg,
    'editor.placeholder.foreground': ghost,
    'editorLineNumber.foreground': lineNumber,
    'editorLineNumber.activeForeground': lineNumberActive,
    'editorLineNumber.dimmedForeground': lineNumber,
    'editorCursor.foreground': cursor,
    'editorCursor.background': bg,
    'editorMultiCursor.primary.foreground': cursor,
    'editorMultiCursor.secondary.foreground': alpha(cursor, 0.75),
    'editor.selectionBackground': selection,
    'editor.inactiveSelectionBackground': alpha(selection, 0.25),
    'editor.selectionHighlightBackground': alpha(selection, 0.22),
    'editor.selectionHighlightBorder': hc ? accent : alpha(accent, 0.35),
    'editor.wordHighlightBackground': alpha(selection, 0.2),
    'editor.wordHighlightBorder': hc ? windowBorder : alpha(fg, 0.25),
    'editor.wordHighlightStrongBackground': alpha(accent, 0.14),
    'editor.wordHighlightStrongBorder': hc ? accent : alpha(accent, 0.4),
    'editor.wordHighlightTextBackground': alpha(selection, 0.2),
    'editor.wordHighlightTextBorder': hc ? windowBorder : alpha(fg, 0.2),
    'editor.findMatchBackground': alpha(warning, dark ? 0.4 : 0.45),
    'editor.findMatchBorder': warning,
    'editor.findMatchForeground': hc ? fgActive : undefined,
    'editor.findMatchHighlightBackground': findMatch,
    'editor.findMatchHighlightBorder': hc ? warning : alpha(warning, 0.35),
    'editor.findRangeHighlightBackground': alpha(selection, 0.15),
    'editor.findRangeHighlightBorder': hc ? windowBorder : undefined,
    'search.resultsInfoForeground': fg2,
    'searchEditor.findMatchBackground': findMatch,
    'searchEditor.findMatchBorder': alpha(warning, 0.5),
    'searchEditor.textInputBorder': inputBorder,
    'editor.hoverHighlightBackground': alpha(selection, 0.25),
    'editor.lineHighlightBackground': dark && !hc ? codeBg : '#00000000',
    'editor.lineHighlightBorder': hc ? windowBorder : dark ? codeBg : dayDivider,
    'editor.rangeHighlightBackground': alpha(solid(col('chat.highlightBackground')), 0.5),
    'editor.rangeHighlightBorder': hc ? accent : undefined,
    'editor.symbolHighlightBackground': alpha(warning, 0.2),
    'editor.symbolHighlightBorder': hc ? warning : undefined,
    'editor.linkedEditingBackground': alpha(accent, 0.12),
    'editorLink.activeForeground': linkText,
    'editorWhitespace.foreground': alpha(quoteBar, dark ? 0.75 : 1),
    'editorIndentGuide.background1': dayDivider,
    'editorIndentGuide.activeBackground1': quoteBar,
    'editorRuler.foreground': dayDivider,
    'editorCodeLens.foreground': fg2,
    'editorLightBulb.foreground': warning,
    'editorLightBulbAutoFix.foreground': linkRaw,
    'editorBracketMatch.background': alpha(accent, 0.12),
    'editorBracketMatch.border': alpha(accent, hc ? 1 : 0.55),
    'editorBracketHighlight.unexpectedBracket.foreground': S.error,
    'editor.foldBackground': alpha(selection, 0.12),
    'editor.foldPlaceholderForeground': fg2,
    'editorUnicodeHighlight.border': warning,
    'editorUnicodeHighlight.background': alpha(warning, 0.12),
    'editorWatermark.foreground': fg2,
    'editorUnnecessaryCode.opacity': '#000000A0',
    'editorUnnecessaryCode.border': hc ? alpha(fg, 0.6) : undefined,
    'editor.snippetTabstopHighlightBackground': alpha(accent, 0.15),
    'editor.snippetTabstopHighlightBorder': alpha(accent, 0.45),
    'editor.snippetFinalTabstopHighlightBackground': alpha(success, 0.12),
    'editor.snippetFinalTabstopHighlightBorder': alpha(success, 0.6),
    'editor.stackFrameHighlightBackground': alpha(warning, 0.16),
    'editor.focusedStackFrameHighlightBackground': alpha(success, 0.16),
    'editor.inlineValuesForeground': tune(col('chat.secondaryForeground'), over(alpha(accent, 0.1), bg), need.secondary),
    'editor.inlineValuesBackground': alpha(accent, 0.1),
  });
  for (let i = 0; i < 6; i++) {
    c[`editorBracketHighlight.foreground${i + 1}`] = brackets[i];
    c[`editorBracketPairGuide.background${i + 1}`] = alpha(brackets[i], 0.3);
    c[`editorBracketPairGuide.activeBackground${i + 1}`] = alpha(brackets[i], 0.8);
  }
  for (let i = 2; i <= 6; i++) {
    c[`editorIndentGuide.background${i}`] = dayDivider;
    c[`editorIndentGuide.activeBackground${i}`] = quoteBar;
  }

  // ---- Inlay hints, ghost text, sticky scroll -------------------------------------------
  Object.assign(c, {
    'editorInlayHint.background': inlayBg,
    'editorInlayHint.foreground': inlayFg,
    'editorInlayHint.typeBackground': inlayBg,
    'editorInlayHint.typeForeground': tune(S.type, inlayBg, need.secondary),
    'editorInlayHint.parameterBackground': inlayBg,
    'editorInlayHint.parameterForeground': tune(S.number, inlayBg, need.secondary),
    'editorGhostText.foreground': ghost,
    'editorGhostText.border': hc ? alpha(ghost, 0.6) : undefined,
    'editorStickyScroll.background': codeBg,
    'editorStickyScroll.border': hc ? windowBorder : dark ? codeBg : dayDivider,
    'editorStickyScroll.shadow': shadow,
    'editorStickyScrollHover.background': over(hover, codeBg),
    'editorStickyScrollGutter.background': codeBg,
  });

  // ---- Gutter -----------------------------------------------------------------------------
  Object.assign(c, {
    'editorGutter.background': bg,
    'editorGutter.addedBackground': git.added,
    'editorGutter.modifiedBackground': git.modified,
    'editorGutter.deletedBackground': git.deleted,
    'editorGutter.foldingControlForeground': fg2,
    'editorGutter.commentRangeForeground': quoteBar,
    'editorGutter.commentGlyphForeground': fg,
    'editorGutter.commentUnresolvedGlyphForeground': fg,
    'editorGutter.itemGlyphForeground': fg,
    'editorGutter.itemBackground': side,
  });

  // ---- Problems ---------------------------------------------------------------------------
  Object.assign(c, {
    'editorError.foreground': errorRaw,
    'editorError.border': hc ? errorRaw : undefined,
    'editorWarning.foreground': warning,
    'editorWarning.border': hc ? warning : undefined,
    'editorInfo.foreground': linkRaw,
    'editorInfo.border': hc ? linkRaw : undefined,
    'editorHint.foreground': alpha(S.string, 0.8),
    'problemsErrorIcon.foreground': errorRaw,
    'problemsWarningIcon.foreground': warning,
    'problemsInfoIcon.foreground': linkRaw,
    'editorMarkerNavigation.background': widget,
    'editorMarkerNavigationError.background': errorRaw,
    'editorMarkerNavigationError.headerBackground': alpha(errorRaw, 0.12),
    'editorMarkerNavigationWarning.background': warning,
    'editorMarkerNavigationWarning.headerBackground': alpha(warning, 0.12),
    'editorMarkerNavigationInfo.background': linkRaw,
    'editorMarkerNavigationInfo.headerBackground': alpha(linkRaw, 0.12),
  });

  // ---- Overview ruler ---------------------------------------------------------------------
  Object.assign(c, {
    'editorOverviewRuler.background': bg,
    'editorOverviewRuler.border': hc ? windowBorder : divider,
    'editorOverviewRuler.findMatchForeground': alpha(warning, 0.8),
    'editorOverviewRuler.rangeHighlightForeground': alpha(accent, 0.5),
    'editorOverviewRuler.selectionHighlightForeground': alpha(accent, 0.6),
    'editorOverviewRuler.wordHighlightForeground': alpha(fg, 0.4),
    'editorOverviewRuler.wordHighlightStrongForeground': alpha(accent, 0.6),
    'editorOverviewRuler.wordHighlightTextForeground': alpha(fg, 0.3),
    'editorOverviewRuler.modifiedForeground': alpha(git.modified, 0.7),
    'editorOverviewRuler.addedForeground': alpha(git.added, 0.7),
    'editorOverviewRuler.deletedForeground': alpha(git.deleted, 0.7),
    'editorOverviewRuler.errorForeground': errorRaw,
    'editorOverviewRuler.warningForeground': warning,
    'editorOverviewRuler.infoForeground': linkRaw,
    'editorOverviewRuler.bracketMatchForeground': alpha(accent, 0.8),
    'editorOverviewRuler.currentContentForeground': alpha(success, 0.8),
    'editorOverviewRuler.incomingContentForeground': alpha(linkRaw, 0.8),
    'editorOverviewRuler.commonContentForeground': alpha(fg2, 0.6),
  });

  // ---- Widgets: suggest, hover, find ------------------------------------------------------
  const widgetBorder = hc ? windowBorder : popBorder;
  Object.assign(c, {
    'editorWidget.background': widget,
    'editorWidget.foreground': popFg,
    'editorWidget.border': widgetBorder,
    'editorWidget.resizeBorder': accent,
    'editorSuggestWidget.background': widget,
    'editorSuggestWidget.foreground': popFg,
    'editorSuggestWidget.border': widgetBorder,
    'editorSuggestWidget.highlightForeground': highlightText,
    'editorSuggestWidget.focusHighlightForeground': highlightOnSel,
    'editorSuggestWidget.selectedBackground': activeSel,
    'editorSuggestWidget.selectedForeground': activeFg,
    'editorSuggestWidget.selectedIconForeground': activeFg,
    'editorSuggestWidgetStatus.foreground': fg2,
    'editorHoverWidget.background': widget,
    'editorHoverWidget.foreground': popFg,
    'editorHoverWidget.border': widgetBorder,
    'editorHoverWidget.highlightForeground': highlightText,
    'editorHoverWidget.statusBarBackground': embed,
    'debugExceptionWidget.background': widget,
    'debugExceptionWidget.border': errorRaw,
  });

  // ---- Peek view ---------------------------------------------------------------------------
  const peekResultFg = tune(col('sidebar.foreground'), side, need.ui);
  Object.assign(c, {
    'peekView.border': accent,
    'peekViewEditor.background': codeBg,
    'peekViewEditorGutter.background': codeBg,
    'peekViewEditorStickyScroll.background': codeBg,
    'peekViewEditor.matchHighlightBackground': findMatch,
    'peekViewEditor.matchHighlightBorder': hc ? warning : undefined,
    'peekViewResult.background': side,
    'peekViewResult.fileForeground': tune(fgActive, side, need.ui),
    'peekViewResult.lineForeground': peekResultFg,
    'peekViewResult.matchHighlightBackground': findMatch,
    'peekViewResult.selectionBackground': activeSel,
    'peekViewResult.selectionForeground': activeFg,
    'peekViewTitle.background': embed,
    'peekViewTitleLabel.foreground': tune(fgActive, embed, need.ui),
    'peekViewTitleDescription.foreground': tune(col('chat.secondaryForeground'), embed, need.secondary),
  });

  // ---- Diff editor ------------------------------------------------------------------------
  Object.assign(c, {
    'diffEditor.insertedTextBackground': alpha(insertedFill, fillA + 0.08),
    'diffEditor.removedTextBackground': alpha(removedFill, fillA + 0.06),
    'diffEditor.insertedLineBackground': alpha(insertedFill, fillA - 0.04),
    'diffEditor.removedLineBackground': alpha(removedFill, fillA - 0.04),
    'diffEditor.insertedTextBorder': hc ? insertedFill : undefined,
    'diffEditor.removedTextBorder': hc ? removedFill : undefined,
    'diffEditorGutter.insertedLineBackground': alpha(insertedFill, fillA + 0.06),
    'diffEditorGutter.removedLineBackground': alpha(removedFill, fillA + 0.06),
    'diffEditorOverview.insertedForeground': alpha(insertedFill, 0.7),
    'diffEditorOverview.removedForeground': alpha(removedFill, 0.7),
    'diffEditor.border': border,
    'diffEditor.diagonalFill': alpha(quoteBar, 0.5),
    'diffEditor.unchangedRegionBackground': side,
    'diffEditor.unchangedRegionForeground': sideFg,
    'diffEditor.unchangedRegionShadow': shadow,
    'diffEditor.unchangedCodeBackground': alpha(side, 0.6),
    'diffEditor.move.border': alpha(fg2, 0.6),
    'diffEditor.moveActive.border': accent,
    'multiDiffEditor.headerBackground': side,
    'multiDiffEditor.background': bg,
    'multiDiffEditor.border': border,
  });

  // ---- Merge conflicts ---------------------------------------------------------------------
  Object.assign(c, {
    'merge.currentHeaderBackground': alpha(success, 0.4),
    'merge.currentContentBackground': alpha(success, 0.16),
    'merge.incomingHeaderBackground': alpha(linkRaw, 0.4),
    'merge.incomingContentBackground': alpha(linkRaw, 0.16),
    'merge.commonHeaderBackground': alpha(fg2, 0.35),
    'merge.commonContentBackground': alpha(fg2, 0.14),
    'merge.border': hc ? windowBorder : undefined,
    'mergeEditor.change.background': alpha(success, 0.16),
    'mergeEditor.change.word.background': alpha(success, 0.3),
    'mergeEditor.changeBase.background': alpha(errorRaw, 0.14),
    'mergeEditor.changeBase.word.background': alpha(errorRaw, 0.28),
    'mergeEditor.conflict.unhandledUnfocused.border': alpha(warning, 0.6),
    'mergeEditor.conflict.unhandledFocused.border': warning,
    'mergeEditor.conflict.handledUnfocused.border': alpha(success, 0.4),
    'mergeEditor.conflict.handledFocused.border': alpha(success, 0.8),
    'mergeEditor.conflict.handled.minimapOverViewRuler': alpha(success, 0.6),
    'mergeEditor.conflict.unhandled.minimapOverViewRuler': warning,
    'mergeEditor.conflictingLines.background': alpha(warning, 0.16),
    'mergeEditor.conflict.input1.background': alpha(success, 0.2),
    'mergeEditor.conflict.input2.background': alpha(linkRaw, 0.2),
  });

  // ---- Panel ----------------------------------------------------------------------------
  Object.assign(c, {
    'panel.background': bg,
    'panel.border': border,
    'panel.dropBorder': accent,
    'panelTitle.activeBorder': accent,
    'panelTitle.activeForeground': tabActiveFg,
    'panelTitle.inactiveForeground': tune(col('chat.secondaryForeground'), bg, need.secondary),
    'panelTitle.border': hc ? windowBorder : undefined,
    'panelInput.border': inputBorder,
    'panelSection.border': border,
    'panelSection.dropBackground': alpha(accent, 0.14),
    'panelSectionHeader.background': side,
    'panelSectionHeader.foreground': tune(col('sidebar.headerForeground'), side, need.secondary),
    'panelSectionHeader.border': border,
    'panelStickyScroll.background': bg,
    'panelStickyScroll.border': hc ? windowBorder : divider,
    'panelStickyScroll.shadow': shadow,
    'outputView.background': bg,
    'outputViewStickyScroll.background': bg,
  });

  // ---- Status bar ----------------------------------------------------------------------
  Object.assign(c, {
    'statusBar.background': statusBg,
    'statusBar.foreground': statusFg,
    'statusBar.border': hc ? windowBorder : divider,
    'statusBar.focusBorder': accent,
    'statusBar.debuggingBackground': debugBg,
    'statusBar.debuggingForeground': debugFg,
    'statusBar.debuggingBorder': hc ? windowBorder : debugBg,
    'statusBar.noFolderBackground': noFolderBg,
    'statusBar.noFolderForeground': noFolderFg,
    'statusBar.noFolderBorder': hc ? windowBorder : noFolderBg,
    'statusBarItem.activeBackground': alpha(col('sidebar.foreground'), 0.22),
    'statusBarItem.hoverBackground': alpha(col('sidebar.foreground'), 0.12),
    'statusBarItem.hoverForeground': tune(statusFg, over(alpha(col('sidebar.foreground'), 0.12), statusBg), need.ui),
    'statusBarItem.compactHoverBackground': alpha(col('sidebar.foreground'), 0.16),
    'statusBarItem.focusBorder': accent,
    'statusBarItem.remoteBackground': accent,
    'statusBarItem.remoteForeground': tune(accentFg, accent, need.ui),
    'statusBarItem.remoteHoverBackground': buttonHover,
    'statusBarItem.remoteHoverForeground': tune(accentFg, buttonHover, need.ui),
    'statusBarItem.prominentBackground': activeSel,
    'statusBarItem.prominentForeground': noFolderFg,
    'statusBarItem.prominentHoverBackground': mix(activeSel, dark ? '#FFFFFF' : '#000000', 0.06),
    'statusBarItem.prominentHoverForeground': tune(fgActive, mix(activeSel, dark ? '#FFFFFF' : '#000000', 0.06), need.ui),
    'statusBarItem.errorBackground': errorFill.bg,
    'statusBarItem.errorForeground': errorFill.fg,
    'statusBarItem.errorHoverBackground': errorFill.hover,
    'statusBarItem.errorHoverForeground': errorFill.fg,
    'statusBarItem.warningBackground': warningFill.bg,
    'statusBarItem.warningForeground': warningFill.fg,
    'statusBarItem.warningHoverBackground': warningFill.hover,
    'statusBarItem.warningHoverForeground': warningFill.fg,
    'statusBarItem.offlineBackground': offlineFill.bg,
    'statusBarItem.offlineForeground': offlineFill.fg,
    'statusBarItem.offlineHoverBackground': offlineFill.hover,
    'statusBarItem.offlineHoverForeground': offlineFill.fg,
  });

  // ---- Title bar, menus, command center --------------------------------------------------
  const commandCenterBg = hc ? title : alpha(col('sidebar.foreground'), 0.06);
  const commandCenterActiveBg = alpha(col('sidebar.foreground'), 0.12);
  Object.assign(c, {
    'titleBar.activeBackground': title,
    'titleBar.activeForeground': titleFg,
    'titleBar.inactiveBackground': title,
    'titleBar.inactiveForeground': titleFg2,
    'titleBar.border': hc ? windowBorder : solid(col('titleBar.border')),
    'menubar.selectionForeground': titleFg,
    'menubar.selectionBackground': hover,
    'menubar.selectionBorder': hc ? accent : undefined,
    'menu.foreground': popFg,
    'menu.background': widget,
    'menu.selectionForeground': activeFg,
    'menu.selectionBackground': activeSel,
    'menu.selectionBorder': hc ? accent : undefined,
    'menu.separatorBackground': popBorder,
    'menu.border': widgetBorder,
    'commandCenter.foreground': tune(titleFg, over(commandCenterBg, title), need.ui),
    'commandCenter.activeForeground': tune(titleFg, over(commandCenterActiveBg, title), need.ui),
    'commandCenter.inactiveForeground': tune(titleFg2, over(commandCenterBg, title), need.secondary),
    'commandCenter.background': commandCenterBg,
    'commandCenter.activeBackground': commandCenterActiveBg,
    'commandCenter.border': hc ? windowBorder : alpha(col('sidebar.foreground'), 0.16),
    'commandCenter.inactiveBorder': hc ? windowBorder : alpha(col('sidebar.foreground'), 0.1),
    'commandCenter.activeBorder': hc ? accent : alpha(col('sidebar.foreground'), 0.24),
    'commandCenter.debuggingBackground': alpha(accent, 0.3),
  });

  // ---- Notifications, banner ---------------------------------------------------------------
  Object.assign(c, {
    'notificationCenter.border': widgetBorder,
    'notificationCenterHeader.foreground': tune(fgActive, embed, need.ui),
    'notificationCenterHeader.background': embed,
    'notificationToast.border': widgetBorder,
    'notifications.foreground': popFg,
    'notifications.background': widget,
    'notifications.border': popBorder,
    'notificationLink.foreground': linkText,
    'notificationsErrorIcon.foreground': errorRaw,
    'notificationsWarningIcon.foreground': warning,
    'notificationsInfoIcon.foreground': linkRaw,
    'banner.background': activeSel,
    'banner.foreground': activeFg,
    'banner.iconForeground': activeFg,
  });

  // ---- Quick input, keybindings ---------------------------------------------------------
  Object.assign(c, {
    'quickInput.background': widget,
    'quickInput.foreground': popFg,
    'quickInputTitle.background': embed,
    'quickInputList.focusBackground': activeSel,
    'quickInputList.focusForeground': activeFg,
    'quickInputList.focusIconForeground': activeFg,
    'pickerGroup.border': popBorder,
    'pickerGroup.foreground': tuneAll(highlight, [widget], need.ui),
    'keybindingLabel.background': alpha(col('sidebar.foreground'), 0.1),
    'keybindingLabel.foreground': popFg,
    'keybindingLabel.border': hc ? windowBorder : alpha(col('sidebar.foreground'), 0.2),
    'keybindingLabel.bottomBorder': hc ? windowBorder : alpha(col('sidebar.foreground'), 0.3),
    'keybindingTable.headerBackground': side,
    'keybindingTable.rowsBackground': alpha(col('sidebar.foreground'), 0.04),
  });

  // ---- Breadcrumbs ------------------------------------------------------------------------
  Object.assign(c, {
    'breadcrumb.background': bg,
    'breadcrumb.foreground': fg2,
    'breadcrumb.focusForeground': fgStrong,
    'breadcrumb.activeSelectionForeground': accentText,
    'breadcrumbPicker.background': widget,
  });

  // ---- Terminal -----------------------------------------------------------------------------
  Object.assign(c, {
    'terminal.background': bg,
    'terminal.foreground': fg,
    'terminal.border': border,
    'terminal.selectionBackground': selection,
    'terminal.inactiveSelectionBackground': alpha(selection, 0.25),
    'terminal.findMatchBackground': alpha(warning, 0.45),
    'terminal.findMatchBorder': warning,
    'terminal.findMatchHighlightBackground': findMatch,
    'terminal.findMatchHighlightBorder': alpha(warning, 0.35),
    'terminal.hoverHighlightBackground': alpha(selection, 0.2),
    'terminal.dropBackground': alpha(accent, 0.14),
    'terminal.tab.activeBorder': accent,
    'terminal.initialHintForeground': fg2,
    'terminalCursor.foreground': cursor,
    'terminalCursor.background': bg,
    'terminalCommandDecoration.defaultBackground': fg2,
    'terminalCommandDecoration.successBackground': git.added,
    'terminalCommandDecoration.errorBackground': git.deleted,
    'terminalCommandGuide.foreground': quoteBar,
    'terminalOverviewRuler.cursorForeground': alpha(cursor, 0.6),
    'terminalOverviewRuler.findMatchForeground': alpha(warning, 0.6),
    'terminalOverviewRuler.border': divider,
    'terminalStickyScroll.background': side,
    'terminalStickyScroll.border': hc ? windowBorder : divider,
    'terminalStickyScrollHover.background': over(hover, side),
  });
  for (const [name, value] of Object.entries(ansi)) c[`terminal.ansi${name}`] = value;

  // ---- Debugging ------------------------------------------------------------------------
  Object.assign(c, {
    'debugToolBar.background': widget,
    'debugToolBar.border': widgetBorder,
    'debugView.exceptionLabelForeground': errorFill.fg,
    'debugView.exceptionLabelBackground': errorFill.bg,
    'debugView.stateLabelForeground': badgeFg,
    'debugView.stateLabelBackground': badgeBg,
    'debugView.valueChangedHighlight': accent,
    'debugTokenExpression.name': tune(S.keyword, side, need.ui),
    'debugTokenExpression.value': sideFg,
    'debugTokenExpression.string': tune(S.string, side, need.ui),
    'debugTokenExpression.boolean': tune(S.number, side, need.ui),
    'debugTokenExpression.number': tune(S.number, side, need.ui),
    'debugTokenExpression.error': tune(errorRaw, side, need.ui),
    'debugTokenExpression.type': tune(S.type, side, need.ui),
    'debugConsole.infoForeground': infoText,
    'debugConsole.warningForeground': warningText,
    'debugConsole.errorForeground': errorText,
    'debugConsole.sourceForeground': fg2,
    'debugConsoleInputIcon.foreground': accent,
    'debugIcon.breakpointForeground': errorRaw,
    'debugIcon.breakpointDisabledForeground': fg2,
    'debugIcon.breakpointUnverifiedForeground': fg2,
    'debugIcon.breakpointCurrentStackframeForeground': warning,
    'debugIcon.breakpointStackframeForeground': success,
    'debugIcon.startForeground': success,
    'debugIcon.pauseForeground': linkRaw,
    'debugIcon.stopForeground': errorRaw,
    'debugIcon.disconnectForeground': errorRaw,
    'debugIcon.restartForeground': success,
    'debugIcon.stepOverForeground': linkRaw,
    'debugIcon.stepIntoForeground': linkRaw,
    'debugIcon.stepOutForeground': linkRaw,
    'debugIcon.continueForeground': linkRaw,
    'debugIcon.stepBackForeground': linkRaw,
  });

  // ---- Testing ---------------------------------------------------------------------------
  Object.assign(c, {
    'testing.runAction': success,
    'testing.iconPassed': success,
    'testing.iconFailed': errorRaw,
    'testing.iconErrored': errorRaw,
    'testing.iconQueued': warning,
    'testing.iconUnset': fg2,
    'testing.iconSkipped': fg2,
    'testing.peekBorder': errorRaw,
    'testing.peekHeaderBackground': alpha(errorRaw, 0.12),
    'testing.message.error.lineBackground': alpha(errorRaw, 0.12),
    'testing.message.error.decorationForeground': errorText,
    'testing.message.info.lineBackground': alpha(linkRaw, 0.12),
    'testing.message.info.decorationForeground': fg2,
    'testing.coveredBackground': alpha(success, 0.14),
    'testing.coveredBorder': alpha(success, 0.4),
    'testing.coveredGutterBackground': alpha(success, 0.5),
    'testing.uncoveredBackground': alpha(errorRaw, 0.14),
    'testing.uncoveredBorder': alpha(errorRaw, 0.4),
    'testing.uncoveredGutterBackground': alpha(errorRaw, 0.5),
    'testing.uncoveredBranchBackground': alpha(errorRaw, 0.3),
  });

  // ---- Git and source control --------------------------------------------------------------
  Object.assign(c, {
    'gitDecoration.addedResourceForeground': git.added,
    'gitDecoration.modifiedResourceForeground': git.modified,
    'gitDecoration.deletedResourceForeground': git.deleted,
    'gitDecoration.renamedResourceForeground': git.renamed,
    'gitDecoration.stageModifiedResourceForeground': git.modified,
    'gitDecoration.stageDeletedResourceForeground': git.deleted,
    'gitDecoration.untrackedResourceForeground': git.untracked,
    'gitDecoration.ignoredResourceForeground': git.ignored,
    'gitDecoration.conflictingResourceForeground': git.conflict,
    'gitDecoration.submoduleResourceForeground': git.submodule,
    'scmGraph.foreground1': S.type,
    'scmGraph.foreground2': S.keyword,
    'scmGraph.foreground3': S.function,
    'scmGraph.foreground4': S.string,
    'scmGraph.foreground5': S.number,
    'scmGraph.historyItemRefColor': accent,
    'scmGraph.historyItemRemoteRefColor': S.keyword,
    'scmGraph.historyItemBaseRefColor': S.number,
    'scmGraph.historyItemHoverDefaultLabelForeground': fg,
    'scmGraph.historyItemHoverLabelForeground': buttonFg,
  });

  // ---- Settings editor ----------------------------------------------------------------------
  Object.assign(c, {
    'settings.headerForeground': fgStrong,
    'settings.modifiedItemIndicator': accent,
    'settings.dropdownBackground': inputBg,
    'settings.dropdownForeground': inputFg,
    'settings.dropdownBorder': inputBorder,
    'settings.dropdownListBorder': widgetBorder,
    'settings.checkboxBackground': inputBg,
    'settings.checkboxForeground': inputFg,
    'settings.checkboxBorder': inputBorder,
    'settings.textInputBackground': inputBg,
    'settings.textInputForeground': inputFg,
    'settings.textInputBorder': inputBorder,
    'settings.numberInputBackground': inputBg,
    'settings.numberInputForeground': inputFg,
    'settings.numberInputBorder': inputBorder,
    'settings.rowHoverBackground': alpha(col('sidebar.foreground'), 0.05),
    'settings.focusedRowBackground': alpha(col('sidebar.foreground'), 0.07),
    'settings.focusedRowBorder': alpha(accent, 0.6),
    'settings.headerBorder': border,
    'settings.sashBorder': border,
    'settings.settingsHeaderHoverForeground': fgStrong,
  });

  // ---- Extensions, welcome, walkthroughs ----------------------------------------------------
  Object.assign(c, {
    'extensionButton.background': buttonBg,
    'extensionButton.foreground': buttonFg,
    'extensionButton.hoverBackground': buttonHover,
    'extensionButton.separator': alpha(buttonFg, 0.4),
    'extensionButton.prominentBackground': buttonBg,
    'extensionButton.prominentForeground': buttonFg,
    'extensionButton.prominentHoverBackground': buttonHover,
    'extensionBadge.remoteBackground': badgeHi,
    'extensionBadge.remoteForeground': badgeHiFg,
    'extensionIcon.starForeground': S.type,
    'extensionIcon.verifiedForeground': accent,
    'extensionIcon.preReleaseForeground': S.number,
    'extensionIcon.sponsorForeground': S.special,
    'welcomePage.background': bg,
    'welcomePage.tileBackground': embed,
    'welcomePage.tileHoverBackground': over(hover, embed),
    'welcomePage.tileBorder': hc ? windowBorder : solid(col('embed.border')),
    'welcomePage.progress.background': inputBg,
    'welcomePage.progress.foreground': accent,
    'walkThrough.embeddedEditorBackground': codeBg === bg ? side : codeBg,
    'walkthrough.stepTitle.foreground': fgStrong,
  });

  // ---- Notebooks --------------------------------------------------------------------------
  Object.assign(c, {
    'notebook.editorBackground': bg,
    'notebook.cellEditorBackground': codeBg,
    'notebook.cellBorderColor': hc ? windowBorder : dayDivider,
    'notebook.cellHoverBackground': alpha(col('sidebar.foreground'), 0.04),
    'notebook.cellInsertionIndicator': accent,
    'notebook.cellStatusBarItemHoverBackground': hover,
    'notebook.cellToolbarSeparator': dayDivider,
    'notebook.focusedCellBackground': alpha(col('sidebar.foreground'), 0.04),
    'notebook.focusedCellBorder': accent,
    'notebook.focusedEditorBorder': accent,
    'notebook.inactiveFocusedCellBorder': alpha(accent, 0.45),
    'notebook.inactiveSelectedCellBorder': alpha(accent, 0.3),
    'notebook.outputContainerBackgroundColor': codeBg === bg ? side : codeBg,
    'notebook.outputContainerBorderColor': dayDivider,
    'notebook.selectedCellBackground': alpha(col('sidebar.foreground'), 0.06),
    'notebook.selectedCellBorder': alpha(accent, 0.4),
    'notebook.symbolHighlightBackground': alpha(accent, 0.12),
    'notebookScrollbarSlider.background': thumb,
    'notebookScrollbarSlider.hoverBackground': thumbHover,
    'notebookScrollbarSlider.activeBackground': alpha(accent, 0.45),
    'notebookStatusErrorIcon.foreground': errorRaw,
    'notebookStatusRunningIcon.foreground': accent,
    'notebookStatusSuccessIcon.foreground': success,
    'notebookEditorOverviewRuler.runningCellForeground': accent,
  });

  // ---- Charts and symbol icons --------------------------------------------------------------
  Object.assign(c, {
    'charts.foreground': fg,
    'charts.lines': alpha(fg2, 0.5),
    'charts.red': S.tag,
    'charts.blue': S.function,
    'charts.yellow': S.type,
    'charts.orange': S.number,
    'charts.green': S.string,
    'charts.purple': S.keyword,
    'ports.iconRunningProcessForeground': success,
    'symbolIcon.arrayForeground': S.operator,
    'symbolIcon.booleanForeground': S.number,
    'symbolIcon.classForeground': S.type,
    'symbolIcon.colorForeground': S.special,
    'symbolIcon.constantForeground': S.number,
    'symbolIcon.constructorForeground': S.function,
    'symbolIcon.enumeratorForeground': S.type,
    'symbolIcon.enumeratorMemberForeground': S.number,
    'symbolIcon.eventForeground': S.tag,
    'symbolIcon.fieldForeground': S.property,
    'symbolIcon.fileForeground': sideFg,
    'symbolIcon.folderForeground': sideFg,
    'symbolIcon.functionForeground': S.function,
    'symbolIcon.interfaceForeground': S.type,
    'symbolIcon.keyForeground': S.keyword,
    'symbolIcon.keywordForeground': S.keyword,
    'symbolIcon.methodForeground': S.function,
    'symbolIcon.moduleForeground': S.type,
    'symbolIcon.namespaceForeground': S.type,
    'symbolIcon.nullForeground': S.number,
    'symbolIcon.numberForeground': S.number,
    'symbolIcon.objectForeground': S.operator,
    'symbolIcon.operatorForeground': S.operator,
    'symbolIcon.packageForeground': S.type,
    'symbolIcon.propertyForeground': S.property,
    'symbolIcon.referenceForeground': S.function,
    'symbolIcon.snippetForeground': sideFg,
    'symbolIcon.stringForeground': S.string,
    'symbolIcon.structForeground': S.type,
    'symbolIcon.textForeground': sideFg,
    'symbolIcon.typeParameterForeground': S.type,
    'symbolIcon.unitForeground': S.number,
    'symbolIcon.variableForeground': S.property,
  });

  // Comments widget
  Object.assign(c, {
    'editorCommentsWidget.resolvedBorder': alpha(fg2, 0.5),
    'editorCommentsWidget.unresolvedBorder': accent,
    'editorCommentsWidget.rangeActiveBackground': alpha(accent, 0.12),
    'editorCommentsWidget.replyInputBackground': inputBg,
  });

  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];

  return {
    $schema: 'vscode://schemas/color-theme',
    name: variant.label,
    type: dark ? 'dark' : 'light',
    semanticHighlighting: true,
    colors: c,
    semanticTokenColors: semanticTokens(S),
    tokenColors: tokenColors(S),
  };
}

// ---------------------------------------------------------------------------
// Semantic tokens

function semanticTokens(S) {
  const italic = (foreground) => ({ foreground, italic: true });
  return {
    namespace: S.type,
    class: S.type,
    'class.defaultLibrary': S.type,
    enum: S.type,
    interface: S.type,
    struct: S.type,
    type: S.type,
    'type.defaultLibrary': S.type,
    typeParameter: S.type,
    builtinType: S.type,
    function: S.function,
    'function.defaultLibrary': S.function,
    method: S.function,
    macro: S.function,
    magicFunction: S.function,
    decorator: italic(S.function),
    attribute: italic(S.function),
    variable: S.variable,
    'variable.defaultLibrary': S.tag,
    parameter: S.number,
    property: S.property,
    'property.defaultLibrary': S.property,
    enumMember: S.number,
    event: S.property,
    keyword: S.keyword,
    modifier: S.keyword,
    selfKeyword: italic(S.special),
    selfParameter: italic(S.special),
    clsParameter: italic(S.special),
    lifetime: italic(S.special),
    label: S.tag,
    comment: italic(S.comment),
    string: S.string,
    character: S.string,
    escapeSequence: S.operator,
    formatSpecifier: S.operator,
    number: S.number,
    boolean: S.number,
    builtinConstant: S.number,
    regexp: S.operator,
    operator: S.operator,
    '*.deprecated': { strikethrough: true },
  };
}

// ---------------------------------------------------------------------------
// TextMate scopes

function tokenColors(S) {
  const rules = [];
  const t = (name, scope, foreground, fontStyle) => {
    const settings = {};
    if (foreground) settings.foreground = foreground;
    if (fontStyle !== undefined) settings.fontStyle = fontStyle;
    rules.push({ name, scope, settings });
  };

  // Comments
  t('Comments', ['comment', 'punctuation.definition.comment'], S.comment, 'italic');
  t('Documentation tags', [
    'storage.type.class.jsdoc',
    'punctuation.definition.block.tag.jsdoc',
    'storage.type.class.doxygen',
    'keyword.other.phpdoc',
    'comment.block.documentation keyword',
    'comment.block.documentation storage.type',
    'comment.block.javadoc keyword',
  ], S.keyword, 'italic');
  t('Documentation types', [
    'entity.name.type.instance.jsdoc',
    'comment.block.documentation entity.name.type',
    'comment.block.javadoc entity.name.type',
  ], S.type, 'italic');
  t('Documentation names', [
    'variable.other.jsdoc',
    'variable.parameter.phpdoc',
    'comment.block.documentation variable',
    'comment.block.javadoc variable.parameter',
  ], S.number, 'italic');

  // Plain text and variables
  t('Variables', [
    'variable',
    'variable.other',
    'variable.other.readwrite',
    'variable.other.constant',
    'variable.other.object',
    'meta.definition.variable.name',
    'entity.name.variable',
    'meta.template.expression',
    'meta.embedded',
    'source.groovy.embedded',
    'text.html',
  ], S.variable);
  t('This and self', [
    'variable.language',
    'variable.language.this',
    'variable.language.self',
    'variable.language.super',
    'variable.language.special.self',
    'variable.parameter.function.language.special.self.python',
    'variable.parameter.function.language.special.cls.python',
    'entity.name.lifetime.rust',
    'punctuation.definition.lifetime.rust',
    'storage.modifier.lifetime.rust',
  ], S.special, 'italic');
  t('Parameters', [
    'variable.parameter',
    'variable.parameter.function',
    'entity.name.variable.parameter',
    'meta.function.parameters variable.other',
    'meta.parameters variable.other.readwrite',
  ], S.number);
  t('Properties', [
    'variable.other.property',
    'variable.other.object.property',
    'variable.other.member',
    'variable.object.property',
    'meta.object-literal.key',
    'support.variable.property',
    'support.type.property-name',
    'support.type.vendored.property-name',
    'entity.name.variable.field',
    'meta.field.declaration entity.name.variable',
  ], S.property);
  t('Built-in variables', ['support.variable', 'variable.other.predefined', 'variable.interpolation'], S.tag);

  // Strings
  t('Strings', [
    'string',
    'string.quoted',
    'string.template',
    'string.unquoted',
    'string.other.symbol',
    'constant.other.symbol',
    'punctuation.definition.string',
    'meta.attribute-selector',
    'string.quoted.docstring',
  ], S.string);
  t('Escapes and placeholders', [
    'constant.character.escape',
    'constant.character.format.placeholder',
    'constant.other.placeholder',
    'constant.character.string.escape',
    'string.interpolated punctuation.definition',
    'keyword.other.template',
    'keyword.other.substitution',
  ], S.operator);
  t('Interpolation', [
    'punctuation.section.embedded',
    'punctuation.section.embedded.begin',
    'punctuation.section.embedded.end',
    'punctuation.definition.template-expression.begin',
    'punctuation.definition.template-expression.end',
    'punctuation.definition.interpolation',
    'punctuation.section.interpolation',
  ], S.keyword);

  // Regular expressions
  t('Regular expressions', ['string.regexp', 'source.regexp'], S.operator);
  t('Regular expression groups', [
    'punctuation.definition.group.regexp',
    'punctuation.definition.group.assertion.regexp',
    'meta.assertion.look-ahead.regexp',
    'meta.assertion.look-behind.regexp',
    'meta.assertion.negative-look-ahead.regexp',
    'meta.assertion.negative-look-behind.regexp',
    'punctuation.definition.group.capture.regexp',
    'punctuation.definition.group.no-capture.regexp',
  ], S.type);
  t('Regular expression classes', [
    'constant.other.character-class.regexp',
    'constant.other.character-class.set.regexp',
    'constant.character.character-class.regexp',
    'constant.other.character-class.range.regexp',
    'punctuation.definition.character-class.regexp',
    'constant.character.set.regexp',
  ], S.number);
  t('Regular expression operators', [
    'keyword.operator.quantifier.regexp',
    'keyword.control.anchor.regexp',
    'keyword.operator.or.regexp',
    'keyword.operator.negation.regexp',
    'keyword.control.set.regexp',
  ], S.keyword);
  t('Regular expression references', ['keyword.other.back-reference.regexp', 'variable.other.regexp'], S.tag);

  // Numbers and constants
  t('Numbers', ['constant.numeric', 'keyword.other.unit', 'constant.numeric.decimal', 'entity.other.keyframe-offset.css'], S.number);
  t('Constants', [
    'constant',
    'constant.language',
    'constant.language.boolean',
    'constant.language.null',
    'constant.language.undefined',
    'constant.character',
    'constant.other',
    'constant.other.caps',
    'constant.other.enum',
    'support.constant',
    'variable.other.enummember',
    'entity.name.constant',
    'constant.character.entity',
    'punctuation.definition.entity',
    'constant.sha.git-rebase',
  ], S.number);

  // Keywords and storage
  t('Keywords and storage', [
    'keyword',
    'keyword.control',
    'keyword.other',
    'keyword.operator.new',
    'keyword.operator.expression',
    'keyword.operator.word',
    'keyword.operator.wordlike',
    'keyword.operator.logical.python',
    'keyword.operator.instanceof',
    'keyword.operator.typeof',
    'keyword.operator.delete',
    'keyword.operator.in',
    'keyword.operator.of',
    'keyword.operator.void',
    'keyword.operator.sizeof',
    'keyword.operator.alignof',
    'keyword.operator.cast',
    'keyword.operator.is',
    'keyword.operator.as',
    'keyword.operator.spread',
    'keyword.operator.rest',
    'storage',
    'storage.type',
    'storage.modifier',
    'storage.type.function.arrow',
    'storage.type.primitive.java',
    'keyword.control.directive',
    'keyword.control.at-rule',
    'meta.preprocessor',
    'meta.tag.preprocessor.xml',
    'keyword.other.important',
    'fenced_code.block.language',
  ], S.keyword);

  // Operators and punctuation
  t('Operators and punctuation', [
    'keyword.operator',
    'punctuation',
    'punctuation.separator',
    'punctuation.terminator',
    'punctuation.accessor',
    'punctuation.section',
    'punctuation.definition.tag',
    'punctuation.separator.key-value',
    'punctuation.separator.inheritance.php',
    'keyword.operator.type.annotation',
    'meta.tag',
    'meta.separator',
    'constant.other.color',
    'entity.other.attribute-name.pseudo-class',
    'entity.other.attribute-name.pseudo-element',
  ], S.operator);

  // Functions
  t('Functions', [
    'entity.name.function',
    'entity.name.function.member',
    'entity.name.function.preprocessor',
    'entity.name.function.macro',
    'entity.name.command',
    'meta.function-call entity.name.function',
    'meta.function-call.generic',
    'meta.method-call entity.name.function',
    'support.function',
    'support.function.builtin',
    'support.function.misc.css',
    'support.function.transform.css',
    'support.macro',
    'variable.function',
    'keyword.other.special-method',
  ], S.function);
  t('Decorators and attributes', [
    'meta.decorator',
    'entity.name.function.decorator',
    'punctuation.decorator',
    'meta.function.decorator.python',
    'support.token.decorator.python',
    'punctuation.definition.decorator',
    'storage.type.annotation',
    'meta.annotation',
    'meta.attribute.rust',
    'punctuation.definition.attribute.rust',
    'storage.modifier.attribute.swift',
    'keyword.other.attribute.swift',
  ], S.function, 'italic');

  // Types
  t('Types and classes', [
    'entity.name.type',
    'entity.name.class',
    'entity.name.struct',
    'entity.name.enum',
    'entity.name.interface',
    'entity.name.namespace',
    'entity.name.module',
    'entity.name.package',
    'entity.name.scope-resolution',
    'entity.name.type.parameter',
    'entity.other.inherited-class',
    'support.class',
    'support.class.component',
    'support.type',
    'support.type.primitive',
    'support.type.builtin',
    'storage.type.java',
    'storage.type.generic.java',
    'storage.type.object.array.java',
    'storage.type.cs',
    'storage.type.numeric.go',
    'storage.type.string.go',
    'storage.type.boolean.go',
    'storage.type.byte.go',
    'storage.type.error.go',
    'storage.type.rune.go',
    'storage.type.uintptr.go',
    'keyword.type',
    'entity.name.tag.namespace',
    'entity.name.type.anchor.yaml',
    'variable.other.alias.yaml',
    'punctuation.definition.anchor.yaml',
    'punctuation.definition.alias.yaml',
    'entity.name.section.group-title.ini',
    'support.type.property-name.table.toml',
  ], S.type);

  // Tags and attributes
  t('Tags', ['entity.name.tag', 'meta.tag.sgml', 'entity.name.tag.css', 'entity.name.tag.yaml', 'entity.name.label', 'markup.deleted.git_gutter'], S.tag);
  t('Attributes', ['entity.other.attribute-name'], S.keyword, 'italic');
  t('CSS classes', ['entity.other.attribute-name.class', 'entity.other.attribute-name.class.css', 'entity.other.attribute-name.parent-selector'], S.type, '');
  t('CSS ids', ['entity.other.attribute-name.id.css', 'entity.other.attribute-name.id'], S.number, '');
  t('CSS variables', ['variable.css', 'variable.scss', 'variable.less', 'variable.argument.css', 'support.type.custom-property', 'variable.other.php', 'punctuation.definition.variable.php', 'variable.other.readwrite.instance.ruby', 'variable.other.readwrite.class.ruby', 'punctuation.definition.variable.ruby'], S.tag);
  t('Shell variables', ['variable.other.normal.shell', 'variable.other.positional.shell', 'variable.other.special.shell', 'variable.other.bracket.shell', 'punctuation.definition.variable.shell'], S.tag);
  t('CSS values', ['support.constant.property-value', 'support.constant.font-name', 'support.constant.color', 'support.constant.media'], S.number);

  // JSON keys, colored by depth
  const levels = [S.keyword, S.type, S.number, S.tag, S.function, S.special, S.keyword, S.type];
  const dict = 'meta.structure.dictionary.json';
  const value = 'meta.structure.dictionary.value.json';
  levels.forEach((color, depth) => {
    const path = [];
    for (let i = 0; i < depth; i++) path.push(dict, value);
    t(`JSON key, level ${depth}`, [['source.json', ...path, dict, 'support.type.property-name.json'].join(' ')], color);
  });
  t('JSON punctuation', ['support.type.property-name.json punctuation', 'punctuation.support.type.property-name.json'], S.operator);

  // Markup and Markdown
  t('Headings', [
    'markup.heading',
    'markup.heading entity.name',
    'markup.heading.setext',
    'entity.name.section.markdown',
    'punctuation.definition.heading.markdown',
    'heading.1.markdown',
    'heading.2.markdown',
    'heading.3.markdown',
    'heading.4.markdown',
    'heading.5.markdown',
    'heading.6.markdown',
    'entity.name.section.latex',
    'support.function.section.latex',
  ], S.heading, 'bold');
  t('Bold', ['markup.bold', 'punctuation.definition.bold'], S.tag, 'bold');
  t('Italic', ['markup.italic', 'punctuation.definition.italic'], S.tag, 'italic');
  t('Bold italic', ['markup.bold markup.italic', 'markup.italic markup.bold'], S.tag, 'bold italic');
  t('Strikethrough', ['markup.strikethrough'], undefined, 'strikethrough');
  t('Underline', ['markup.underline'], undefined, 'underline');
  t('Inline code', [
    'markup.inline.raw',
    'markup.inline.raw.string.markdown',
    'markup.raw',
    'markup.fenced_code.block.markdown',
    'punctuation.definition.raw.markdown',
    'punctuation.definition.markdown',
    'markup.raw.block',
  ], S.code);
  t('Code block language', ['fenced_code.block.language.markdown', 'fenced_code.block.language.attributes.markdown'], S.keyword, 'italic');
  t('Quotes', ['markup.quote', 'punctuation.definition.quote.begin.markdown'], S.quote, 'italic');
  t('Lists', ['punctuation.definition.list.begin.markdown', 'beginning.punctuation.definition.list.markdown', 'beginning.punctuation.definition.quote.markdown'], S.heading);
  t('Link text', ['string.other.link.title.markdown', 'string.other.link.description.markdown', 'string.other.link.description.title.markdown', 'constant.other.reference.link.markdown', 'meta.link.reference.def.markdown'], S.function);
  t('Links', ['markup.underline.link', 'markup.underline.link.markdown', 'markup.underline.link.image.markdown', 'string.other.link', 'meta.link.inline.markdown markup.underline.link', 'constant.other.uri'], S.link, 'underline');
  t('Link punctuation', ['punctuation.definition.link', 'punctuation.definition.metadata.markdown', 'punctuation.definition.string.begin.markdown', 'punctuation.definition.string.end.markdown'], S.operator);
  t('Separators', ['meta.separator.markdown', 'punctuation.definition.thematic-break.markdown'], S.operator);
  t('Tables', ['punctuation.definition.table.markdown', 'markup.table punctuation'], S.operator);

  // Diffs
  t('Inserted', ['markup.inserted', 'markup.inserted.diff', 'meta.diff.header.to-file', 'punctuation.definition.to-file.diff', 'punctuation.definition.inserted.diff'], S.inserted);
  t('Deleted', ['markup.deleted', 'markup.deleted.diff', 'meta.diff.header.from-file', 'punctuation.definition.from-file.diff', 'punctuation.definition.deleted.diff'], S.deleted);
  t('Changed', ['markup.changed', 'markup.changed.diff', 'punctuation.definition.changed.diff'], S.changed);
  t('Diff headers', ['meta.diff.range', 'meta.diff.header', 'meta.diff.index', 'punctuation.definition.range.diff', 'meta.diff.header.git'], S.keyword);

  // Errors
  t('Invalid', ['invalid', 'invalid.illegal', 'invalid.broken', 'invalid.unimplemented'], S.error);
  t('Deprecated', ['invalid.deprecated'], S.error, 'strikethrough');

  // Logs and output
  t('Log info', ['token.info-token', 'log.info'], S.function);
  t('Log warnings', ['token.warn-token', 'log.warning'], S.changed);
  t('Log errors', ['token.error-token', 'log.error'], S.error);
  t('Log debug', ['token.debug-token', 'log.debug'], S.keyword);

  return rules;
}

// ---------------------------------------------------------------------------

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const v of VARIANTS) {
    const theme = build(v);
    const file = path.join(OUT_DIR, `${v.id}-color-theme.json`);
    fs.writeFileSync(file, `${JSON.stringify(theme, null, 2)}\n`);
    console.log(`${path.relative(ROOT, file)}  (${Object.keys(theme.colors).length} colors, ${theme.tokenColors.length} token rules)`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
