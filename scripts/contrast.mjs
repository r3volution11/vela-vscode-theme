#!/usr/bin/env node
// Checks every theme listed in package.json:
//
//   1. the file parses, and every color is #RRGGBB or #RRGGBBAA;
//   2. WCAG contrast of text against its background;
//   3. syntax roles that sit too close together (a warning, not a failure).
//
//   node scripts/contrast.mjs
//
// Targets, the same ones Vela's app themes use for nick colors:
//
//                                         ordinary   high contrast
//   editor text                             7:1          7:1
//   syntax colors (all but comments)        4.5:1        7:1
//   comments, line numbers, secondary text  4.5:1        7:1
//   sidebar, status bar, tabs, other UI     4.5:1        7:1
//
// Translucent colors are composited over the surface they sit on. Exits 1 on
// any invalid color or contrast failure. Deliberately shares no code with
// build.mjs, so it checks the output rather than the generator's own math.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const themes = pkg.contributes?.themes ?? [];

// Syntax roles closer than this in OKLab draw a warning.
const TOO_CLOSE = 0.06;

// ---------------------------------------------------------------------------
// Color math (WCAG 2.x relative luminance; OKLab for distance)

const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

function rgba(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
    a: hex.length === 9 ? parseInt(hex.slice(7, 9), 16) / 255 : 1,
  };
}

function composite(top, under) {
  const t = rgba(top);
  const u = rgba(under);
  const ch = (x, y) => Math.round(x * t.a + y * (1 - t.a)).toString(16).padStart(2, '0');
  return `#${ch(t.r, u.r)}${ch(t.g, u.g)}${ch(t.b, u.b)}`;
}

const channel = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

function luminance(hex) {
  const { r, g, b } = rgba(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function oklab(hex) {
  const { r, g, b } = rgba(hex);
  const [R, G, B] = [r, g, b].map(channel);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const distance = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]));

// ---------------------------------------------------------------------------
// 1. Validation

let failures = 0;
const problems = [];
const loaded = [];

for (const entry of themes) {
  const file = path.join(ROOT, entry.path);
  let theme;
  try {
    theme = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    problems.push(`${entry.path}: ${err.message}`);
    continue;
  }
  const bad = [];
  const check = (where, value) => {
    if (typeof value !== 'string' || !HEX.test(value)) bad.push(`${where} = ${JSON.stringify(value)}`);
  };
  let count = 0;
  for (const [key, value] of Object.entries(theme.colors ?? {})) {
    check(`colors["${key}"]`, value);
    count++;
  }
  (theme.tokenColors ?? []).forEach((rule, i) => {
    for (const prop of ['foreground', 'background']) {
      if (rule.settings?.[prop] !== undefined) {
        check(`tokenColors[${i}].settings.${prop}`, rule.settings[prop]);
        count++;
      }
    }
  });
  for (const [key, value] of Object.entries(theme.semanticTokenColors ?? {})) {
    const fg = typeof value === 'string' ? value : value.foreground;
    if (fg !== undefined) {
      check(`semanticTokenColors["${key}"]`, fg);
      count++;
    }
  }
  if (theme.name !== entry.label) bad.push(`name "${theme.name}" differs from the label "${entry.label}"`);
  if (bad.length) problems.push(`${entry.path}:\n    ${bad.join('\n    ')}`);
  loaded.push({ entry, theme, count });
}

const totalColors = loaded.reduce((n, t) => n + t.count, 0);
if (problems.length) {
  failures += problems.length;
  console.log(`Invalid themes:\n  ${problems.join('\n  ')}\n`);
} else {
  console.log(`Validated ${loaded.length} themes: ${totalColors} colors, all #RRGGBB or #RRGGBBAA.\n`);
}

// ---------------------------------------------------------------------------
// 2. Contrast

const CATEGORIES = ['Editor text', 'Syntax', 'Comments', 'Code surfaces', 'Secondary', 'Sidebar', 'Status bar', 'Tabs', 'Other UI'];

function targetsFor(hc) {
  const t = hc ? 7 : 4.5;
  return { text: 7, syntax: t, comment: t, secondary: t, ui: t };
}

const isCommentRule = (rule) => {
  const scopes = Array.isArray(rule.scope) ? rule.scope : String(rule.scope ?? '').split(',');
  return scopes.length > 0 && scopes.every((s) => {
    const last = s.trim().split(/\s+/).pop();
    return last.startsWith('comment') || last.startsWith('punctuation.definition.comment');
  });
};

const GIT = ['added', 'modified', 'deleted', 'renamed', 'stageModified', 'stageDeleted', 'untracked', 'conflicting', 'submodule'];

// [category, level, foreground key, background keys from top to bottom]
const UI_CHECKS = [
  ['Editor text', 'text', 'editor.foreground', ['editor.background']],

  ['Secondary', 'secondary', 'editorLineNumber.foreground', ['editor.background']],
  ['Secondary', 'secondary', 'editorLineNumber.activeForeground', ['editor.background']],
  ['Secondary', 'secondary', 'editorCodeLens.foreground', ['editor.background']],
  ['Secondary', 'secondary', 'editorInlayHint.foreground', ['editorInlayHint.background', 'editor.background']],
  ['Secondary', 'secondary', 'editorInlayHint.typeForeground', ['editorInlayHint.typeBackground', 'editor.background']],
  ['Secondary', 'secondary', 'editorInlayHint.parameterForeground', ['editorInlayHint.parameterBackground', 'editor.background']],
  ['Secondary', 'secondary', 'editorGhostText.foreground', ['editor.background']],
  ['Secondary', 'secondary', 'editor.placeholder.foreground', ['editor.background']],
  ['Secondary', 'secondary', 'editor.foldPlaceholderForeground', ['editor.background']],
  ['Secondary', 'secondary', 'editor.inlineValuesForeground', ['editor.inlineValuesBackground', 'editor.background']],
  ['Secondary', 'secondary', 'editorWatermark.foreground', ['editor.background']],
  ['Secondary', 'secondary', 'breadcrumb.foreground', ['breadcrumb.background']],
  ['Secondary', 'secondary', 'descriptionForeground', ['editor.background']],
  ['Secondary', 'secondary', 'descriptionForeground', ['sideBar.background']],
  ['Secondary', 'secondary', 'descriptionForeground', ['editorWidget.background']],
  ['Secondary', 'secondary', 'search.resultsInfoForeground', ['sideBar.background']],
  ['Secondary', 'secondary', 'input.placeholderForeground', ['input.background']],
  ['Secondary', 'secondary', 'editorSuggestWidgetStatus.foreground', ['editorSuggestWidget.background']],
  ['Secondary', 'secondary', 'terminal.initialHintForeground', ['terminal.background']],
  ['Secondary', 'secondary', 'debugConsole.sourceForeground', ['panel.background']],
  ['Secondary', 'secondary', 'peekViewTitleDescription.foreground', ['peekViewTitle.background']],
  ['Secondary', 'secondary', 'testing.message.info.decorationForeground', ['editor.background']],

  ['Sidebar', 'ui', 'sideBar.foreground', ['sideBar.background']],
  ['Sidebar', 'ui', 'sideBarTitle.foreground', ['sideBarTitle.background', 'sideBar.background']],
  ['Sidebar', 'ui', 'sideBarSectionHeader.foreground', ['sideBarSectionHeader.background', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.activeSelectionForeground', ['list.activeSelectionBackground', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.inactiveSelectionForeground', ['list.inactiveSelectionBackground', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.focusForeground', ['list.focusBackground', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.hoverForeground', ['list.hoverBackground', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.highlightForeground', ['sideBar.background']],
  ['Sidebar', 'ui', 'list.focusHighlightForeground', ['list.activeSelectionBackground', 'sideBar.background']],
  ['Sidebar', 'ui', 'list.errorForeground', ['sideBar.background']],
  ['Sidebar', 'ui', 'list.warningForeground', ['sideBar.background']],
  ['Sidebar', 'ui', 'list.invalidItemForeground', ['sideBar.background']],
  ['Sidebar', 'secondary', 'list.deemphasizedForeground', ['sideBar.background']],
  ...GIT.map((g) => ['Sidebar', 'ui', `gitDecoration.${g}ResourceForeground`, ['sideBar.background']]),
  ['Sidebar', 'secondary', 'gitDecoration.ignoredResourceForeground', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.name', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.value', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.string', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.number', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.boolean', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.error', ['sideBar.background']],
  ['Sidebar', 'ui', 'debugTokenExpression.type', ['sideBar.background']],

  ['Status bar', 'ui', 'statusBar.foreground', ['statusBar.background']],
  ['Status bar', 'ui', 'statusBar.debuggingForeground', ['statusBar.debuggingBackground']],
  ['Status bar', 'ui', 'statusBar.noFolderForeground', ['statusBar.noFolderBackground']],
  ['Status bar', 'ui', 'statusBarItem.hoverForeground', ['statusBarItem.hoverBackground', 'statusBar.background']],
  ['Status bar', 'ui', 'statusBarItem.remoteForeground', ['statusBarItem.remoteBackground']],
  ['Status bar', 'ui', 'statusBarItem.remoteHoverForeground', ['statusBarItem.remoteHoverBackground']],
  ['Status bar', 'ui', 'statusBarItem.prominentForeground', ['statusBarItem.prominentBackground']],
  ['Status bar', 'ui', 'statusBarItem.prominentHoverForeground', ['statusBarItem.prominentHoverBackground']],
  ['Status bar', 'ui', 'statusBarItem.errorForeground', ['statusBarItem.errorBackground']],
  ['Status bar', 'ui', 'statusBarItem.errorHoverForeground', ['statusBarItem.errorHoverBackground']],
  ['Status bar', 'ui', 'statusBarItem.warningForeground', ['statusBarItem.warningBackground']],
  ['Status bar', 'ui', 'statusBarItem.warningHoverForeground', ['statusBarItem.warningHoverBackground']],
  ['Status bar', 'ui', 'statusBarItem.offlineForeground', ['statusBarItem.offlineBackground']],
  ['Status bar', 'ui', 'statusBarItem.offlineHoverForeground', ['statusBarItem.offlineHoverBackground']],

  ['Tabs', 'ui', 'tab.activeForeground', ['tab.activeBackground']],
  ['Tabs', 'ui', 'tab.inactiveForeground', ['tab.inactiveBackground']],
  ['Tabs', 'ui', 'tab.unfocusedActiveForeground', ['tab.unfocusedActiveBackground']],
  ['Tabs', 'ui', 'tab.unfocusedInactiveForeground', ['tab.unfocusedInactiveBackground']],
  ['Tabs', 'ui', 'tab.hoverForeground', ['tab.hoverBackground', 'editorGroupHeader.tabsBackground']],
  ['Tabs', 'ui', 'tab.unfocusedHoverForeground', ['tab.unfocusedHoverBackground', 'editorGroupHeader.tabsBackground']],
  ['Tabs', 'ui', 'tab.selectedForeground', ['tab.selectedBackground']],
  ...GIT.flatMap((g) => [
    ['Tabs', 'ui', `gitDecoration.${g}ResourceForeground`, ['tab.activeBackground']],
    ['Tabs', 'ui', `gitDecoration.${g}ResourceForeground`, ['tab.inactiveBackground']],
  ]),

  ['Other UI', 'ui', 'foreground', ['editor.background']],
  ['Other UI', 'ui', 'foreground', ['sideBar.background']],
  ['Other UI', 'ui', 'foreground', ['panel.background']],
  ['Other UI', 'ui', 'errorForeground', ['editor.background']],
  ['Other UI', 'ui', 'errorForeground', ['sideBar.background']],
  ['Other UI', 'ui', 'textLink.foreground', ['editor.background']],
  ['Other UI', 'ui', 'textLink.foreground', ['sideBar.background']],
  ['Other UI', 'ui', 'textLink.foreground', ['editorWidget.background']],
  ['Other UI', 'ui', 'textLink.activeForeground', ['editor.background']],
  ['Other UI', 'ui', 'textPreformat.foreground', ['textPreformat.background', 'editor.background']],
  ['Other UI', 'ui', 'editorLink.activeForeground', ['editor.background']],
  ['Other UI', 'ui', 'titleBar.activeForeground', ['titleBar.activeBackground']],
  ['Other UI', 'secondary', 'titleBar.inactiveForeground', ['titleBar.inactiveBackground']],
  ['Other UI', 'ui', 'commandCenter.foreground', ['commandCenter.background', 'titleBar.activeBackground']],
  ['Other UI', 'ui', 'commandCenter.activeForeground', ['commandCenter.activeBackground', 'titleBar.activeBackground']],
  ['Other UI', 'secondary', 'commandCenter.inactiveForeground', ['commandCenter.background', 'titleBar.inactiveBackground']],
  ['Other UI', 'ui', 'menubar.selectionForeground', ['menubar.selectionBackground', 'titleBar.activeBackground']],
  ['Other UI', 'ui', 'activityBar.foreground', ['activityBar.activeBackground', 'activityBar.background']],
  ['Other UI', 'secondary', 'activityBar.inactiveForeground', ['activityBar.background']],
  ['Other UI', 'ui', 'activityBarTop.foreground', ['sideBar.background']],
  ['Other UI', 'secondary', 'activityBarTop.inactiveForeground', ['sideBar.background']],
  ['Other UI', 'ui', 'activityBarBadge.foreground', ['activityBarBadge.background']],
  ['Other UI', 'ui', 'badge.foreground', ['badge.background']],
  ['Other UI', 'ui', 'profileBadge.foreground', ['profileBadge.background']],
  ['Other UI', 'ui', 'panelTitle.activeForeground', ['panel.background']],
  ['Other UI', 'secondary', 'panelTitle.inactiveForeground', ['panel.background']],
  ['Other UI', 'ui', 'panelSectionHeader.foreground', ['panelSectionHeader.background']],
  ['Other UI', 'ui', 'terminal.foreground', ['terminal.background']],
  ['Other UI', 'ui', 'input.foreground', ['input.background']],
  ['Other UI', 'ui', 'inputOption.activeForeground', ['inputOption.activeBackground', 'input.background']],
  ['Other UI', 'ui', 'inputValidation.errorForeground', ['inputValidation.errorBackground']],
  ['Other UI', 'ui', 'inputValidation.warningForeground', ['inputValidation.warningBackground']],
  ['Other UI', 'ui', 'inputValidation.infoForeground', ['inputValidation.infoBackground']],
  ['Other UI', 'ui', 'dropdown.foreground', ['dropdown.background']],
  ['Other UI', 'ui', 'dropdown.foreground', ['dropdown.listBackground']],
  ['Other UI', 'ui', 'checkbox.foreground', ['checkbox.background']],
  ['Other UI', 'ui', 'button.foreground', ['button.background']],
  ['Other UI', 'ui', 'button.foreground', ['button.hoverBackground']],
  ['Other UI', 'ui', 'button.secondaryForeground', ['button.secondaryBackground']],
  ['Other UI', 'ui', 'button.secondaryForeground', ['button.secondaryHoverBackground']],
  ['Other UI', 'ui', 'extensionButton.prominentForeground', ['extensionButton.prominentBackground']],
  ['Other UI', 'ui', 'extensionButton.prominentForeground', ['extensionButton.prominentHoverBackground']],
  ['Other UI', 'ui', 'extensionButton.foreground', ['extensionButton.background']],
  ['Other UI', 'ui', 'extensionBadge.remoteForeground', ['extensionBadge.remoteBackground']],
  ['Other UI', 'ui', 'menu.foreground', ['menu.background']],
  ['Other UI', 'ui', 'menu.selectionForeground', ['menu.selectionBackground']],
  ['Other UI', 'ui', 'quickInput.foreground', ['quickInput.background']],
  ['Other UI', 'ui', 'quickInputList.focusForeground', ['quickInputList.focusBackground']],
  ['Other UI', 'ui', 'pickerGroup.foreground', ['quickInput.background']],
  ['Other UI', 'ui', 'keybindingLabel.foreground', ['keybindingLabel.background', 'quickInput.background']],
  ['Other UI', 'ui', 'editorWidget.foreground', ['editorWidget.background']],
  ['Other UI', 'ui', 'editorSuggestWidget.foreground', ['editorSuggestWidget.background']],
  ['Other UI', 'ui', 'editorSuggestWidget.selectedForeground', ['editorSuggestWidget.selectedBackground']],
  ['Other UI', 'ui', 'editorSuggestWidget.highlightForeground', ['editorSuggestWidget.background']],
  ['Other UI', 'ui', 'editorSuggestWidget.focusHighlightForeground', ['editorSuggestWidget.selectedBackground']],
  ['Other UI', 'ui', 'editorHoverWidget.foreground', ['editorHoverWidget.background']],
  ['Other UI', 'ui', 'editorHoverWidget.highlightForeground', ['editorHoverWidget.background']],
  ['Other UI', 'ui', 'notifications.foreground', ['notifications.background']],
  ['Other UI', 'ui', 'notificationCenterHeader.foreground', ['notificationCenterHeader.background']],
  ['Other UI', 'ui', 'notificationLink.foreground', ['notifications.background']],
  ['Other UI', 'ui', 'banner.foreground', ['banner.background']],
  ['Other UI', 'ui', 'peekViewTitleLabel.foreground', ['peekViewTitle.background']],
  ['Other UI', 'ui', 'peekViewResult.fileForeground', ['peekViewResult.background']],
  ['Other UI', 'ui', 'peekViewResult.lineForeground', ['peekViewResult.background']],
  ['Other UI', 'ui', 'peekViewResult.selectionForeground', ['peekViewResult.selectionBackground', 'peekViewResult.background']],
  ['Other UI', 'ui', 'breadcrumb.focusForeground', ['breadcrumb.background']],
  ['Other UI', 'ui', 'breadcrumb.activeSelectionForeground', ['breadcrumb.background']],
  ['Other UI', 'ui', 'settings.headerForeground', ['editor.background']],
  ['Other UI', 'ui', 'settings.textInputForeground', ['settings.textInputBackground']],
  ['Other UI', 'ui', 'settings.numberInputForeground', ['settings.numberInputBackground']],
  ['Other UI', 'ui', 'settings.dropdownForeground', ['settings.dropdownBackground']],
  ['Other UI', 'ui', 'settings.checkboxForeground', ['settings.checkboxBackground']],
  ['Other UI', 'ui', 'debugConsole.infoForeground', ['panel.background']],
  ['Other UI', 'ui', 'debugConsole.warningForeground', ['panel.background']],
  ['Other UI', 'ui', 'debugConsole.errorForeground', ['panel.background']],
  ['Other UI', 'ui', 'debugView.stateLabelForeground', ['debugView.stateLabelBackground']],
  ['Other UI', 'ui', 'debugView.exceptionLabelForeground', ['debugView.exceptionLabelBackground']],
  ['Other UI', 'ui', 'testing.message.error.decorationForeground', ['editor.background']],
  ['Other UI', 'ui', 'diffEditor.unchangedRegionForeground', ['diffEditor.unchangedRegionBackground']],
  ['Other UI', 'ui', 'editorGroup.dropIntoPromptForeground', ['editorGroup.dropIntoPromptBackground']],
  ['Other UI', 'ui', 'walkthrough.stepTitle.foreground', ['welcomePage.background']],
];

// Surfaces that show code, besides the editor itself.
const CODE_SURFACES = [
  ['current line', ['editor.lineHighlightBackground', 'editor.background']],
  ['peek editor', ['peekViewEditor.background']],
  ['sticky scroll', ['editorStickyScroll.background']],
  ['notebook cell', ['notebook.cellEditorBackground']],
];

const results = [];

for (const { entry, theme } of loaded) {
  const hc = entry.uiTheme.startsWith('hc-');
  const T = targetsFor(hc);
  const c = theme.colors;
  const rows = [];
  const missing = [];

  const surface = (keys) => {
    let color = null;
    for (const key of [...keys].reverse()) {
      const value = c[key];
      if (!value) {
        missing.push(key);
        return null;
      }
      color = color === null ? composite(value, '#000000') : composite(value, color);
      if (color === null) return null;
    }
    return color;
  };
  // The bottom layer must be solid; composite() above treats a translucent
  // bottom over black, which only happens if a theme breaks that rule.

  const measure = (category, level, label, fg, bg) => {
    const fgSolid = composite(fg, bg);
    const value = ratio(fgSolid, bg);
    rows.push({ category, label, value, min: T[level], pass: value >= T[level] });
  };

  for (const [category, level, key, bgKeys] of UI_CHECKS) {
    const bg = surface(bgKeys);
    if (!c[key]) missing.push(key);
    if (!bg || !c[key]) continue;
    measure(category, level, `${key} on ${bgKeys[0]}`, c[key], bg);
  }

  // Syntax: every token color and semantic token color.
  const syntaxColors = [];
  (theme.tokenColors ?? []).forEach((rule) => {
    const fg = rule.settings?.foreground;
    if (fg) syntaxColors.push({ label: `"${rule.name}"`, fg, comment: isCommentRule(rule) });
  });
  for (const [key, value] of Object.entries(theme.semanticTokenColors ?? {})) {
    const fg = typeof value === 'string' ? value : value.foreground;
    if (fg) syntaxColors.push({ label: `semantic ${key}`, fg, comment: key === 'comment' });
  }
  const editorBg = c['editor.background'];
  for (const { label, fg, comment } of syntaxColors) {
    measure(comment ? 'Comments' : 'Syntax', comment ? 'comment' : 'syntax', `${label} ${fg}`, fg, editorBg);
  }
  for (const [name, keys] of CODE_SURFACES) {
    const bg = surface(keys);
    if (!bg) continue;
    for (const { label, fg, comment } of syntaxColors) {
      measure('Code surfaces', comment ? 'comment' : 'syntax', `${label} ${fg} on ${name}`, fg, bg);
    }
  }

  // Syntax roles that are too close to tell apart.
  const sem = theme.semanticTokenColors ?? {};
  const roleColor = (key) => {
    const v = sem[key];
    return typeof v === 'string' ? v : v?.foreground;
  };
  const roles = {
    keyword: roleColor('keyword'),
    function: roleColor('function'),
    string: roleColor('string'),
    number: roleColor('number'),
    type: roleColor('class'),
    tag: roleColor('label'),
    operator: roleColor('operator'),
    'this/self': roleColor('selfKeyword'),
    property: roleColor('property'),
  };
  const names = Object.keys(roles).filter((k) => roles[k]);
  const warnings = [];
  let closest = { d: Infinity };
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const d = distance(roles[names[i]], roles[names[j]]);
      if (d < closest.d) closest = { d, pair: `${names[i]}/${names[j]}` };
      if (d < TOO_CLOSE) warnings.push(`${names[i]} ${roles[names[i]]} and ${names[j]} ${roles[names[j]]} are ${d.toFixed(3)} apart`);
    }
  }

  results.push({ entry, hc, rows, missing: [...new Set(missing)], warnings, closest });
}

// ---------------------------------------------------------------------------
// Report

const pad = (s, n) => String(s).padEnd(n);
for (const { entry, hc, rows, missing, warnings, closest } of results) {
  console.log(`${entry.label} (${entry.uiTheme}${hc ? ', all targets 7:1' : ''})`);
  for (const category of CATEGORIES) {
    const inCat = rows.filter((r) => r.category === category);
    if (!inCat.length) continue;
    const worst = inCat.reduce((a, b) => (b.value < a.value ? b : a));
    const failed = inCat.filter((r) => !r.pass);
    console.log(
      `  ${pad(category, 14)} ${worst.value.toFixed(2).padStart(6)}  min ${pad(worst.min, 4)} ${failed.length ? `FAIL ×${failed.length}` : 'ok     '}  ${pad(inCat.length, 4)} checks, worst: ${worst.label}`,
    );
    for (const r of failed) console.log(`      FAIL ${r.value.toFixed(2)} < ${r.min}: ${r.label}`);
    failures += failed.length;
  }
  console.log(`  ${pad('Closest roles', 14)} ${closest.d.toFixed(3).padStart(6)}  (${closest.pair}; warns under ${TOO_CLOSE})`);
  for (const w of warnings) console.log(`      WARNING: ${w}`);
  if (missing.length) {
    console.log(`      MISSING: ${missing.join(', ')}`);
    failures += missing.length;
  }
  console.log();
}

// Summary: worst ratio per variant and category.
const short = { 'Editor text': 'Text', Syntax: 'Syntax', Comments: 'Comment', 'Code surfaces': 'Code', Secondary: 'Second', Sidebar: 'Sidebar', 'Status bar': 'Status', Tabs: 'Tabs', 'Other UI': 'UI' };
console.log(`${pad('Worst ratio', 26)}${CATEGORIES.map((k) => short[k].padStart(8)).join('')}`);
for (const { entry, rows } of results) {
  const cells = CATEGORIES.map((k) => {
    const inCat = rows.filter((r) => r.category === k);
    return (inCat.length ? Math.min(...inCat.map((r) => r.value)).toFixed(2) : '-').padStart(8);
  });
  console.log(`${pad(entry.label, 26)}${cells.join('')}`);
}

const checks = results.reduce((n, r) => n + r.rows.length, 0);
console.log(`\n${checks} contrast checks across ${results.length} themes: ${failures ? `${failures} problem(s)` : 'all pass'}.`);
process.exit(failures ? 1 : 0);
