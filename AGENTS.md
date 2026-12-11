# Working on Vela Theme

Vela Theme brings the themes of [Vela IRC](https://velairc.app), an open-source IRC app for Mac, iPhone and iPad, to Visual Studio Code. It has eight themes: Vela Night, Vela Midnight and Vela Twilight; their light partners Vela Day, Vela Noon and Vela Dawn; and Vela Night High Contrast and Vela Day High Contrast. They're generated from Vela's own theme files, and the extension runs no code of its own.

This file is the short list of what's always true when you change it. It's written for coding agents, most of which read `AGENTS.md` on their own, and for the people working with them or without them.

## Layout

| Path | What's there |
| --- | --- |
| `themes/` | The eight generated themes, one `<id>-color-theme.json` each. Committed, never edited by hand |
| `scripts/build.mjs` | The generator: which of Vela's colors each role takes, and the nudges that meet the contrast targets |
| `scripts/contrast.mjs` | The check: valid colors and contrast for every theme `package.json` lists |
| `package.json` | The extension: its version, the theme list and the npm scripts |
| `README.md`, `CHANGELOG.md` | Also the listing and changelog on the VS Code Marketplace and Open VSX |
| `.github/workflows/publish.yml` | Publishing, started by a version tag |
| `.vscodeignore` | What stays out of the package |

## Commands

The scripts need Node 18 or later, and no npm packages.

| To | Run |
| --- | --- |
| Regenerate the themes | `npm run build` |
| Check every color and its contrast | `npm run check` |
| Package a `.vsix` | `npm run package` (fetches `vsce` through `npx`) |
| See what the package would hold | `npx --yes @vscode/vsce ls` |

`npm run build` reads Vela's theme files from a checkout of [Vela IRC](https://github.com/r3volution11/Vela-IRC) in a folder named `Vela IRC` beside this one, or from the folder `VELA_THEMES_DIR` names (Vela's `Packages/VelaKit/Sources/VelaTheme/BuiltInThemes`). Check out the Vela branch with the colors you mean to build. The publish workflow has no Vela checkout, so the generated themes are always committed.

`npm run package` writes `vela-theme-<version>.vsix` here. Git ignores it: never commit one.

## Done Means

A change is done when all of these hold. Say in the commit or pull request what you checked, and how.

1. **The themes are regenerated, not hand-edited.** Change Vela's theme file (in Vela's repository, first) or `scripts/build.mjs`, run `npm run build`, and commit the regenerated `themes/` with the change. A hand edit in `themes/` is lost at the next build.
2. **`npm run check` passes.** Every color is `#RRGGBB` or `#RRGGBBAA`, and every text color meets its target against what it sits on. Look into any warning about syntax roles sitting too close, too.

   | Contrast | Ordinary themes | High contrast |
   | --- | --- | --- |
   | Editor text | 7:1 | 7:1 |
   | Syntax colors, comments, line numbers, secondary and interface text | 4.5:1 | 7:1 |

3. **A new or renamed theme is in both lists:** `VARIANTS` in `scripts/build.mjs`, and `contributes.themes` in `package.json`, where the check finds the themes.
4. **It's documented.** `CHANGELOG.md` gets an entry in its newest section, and the README changes wherever it describes the themes, their colors or their contrast.
5. **A release bumps the version.** `version` in `package.json` matches the newest `CHANGELOG.md` heading, such as `## 1.1.0`.
6. **Vela's website gets fresh copies.** Its code blocks use copies of Vela Day and Vela Night. Whenever `themes/vela-day-color-theme.json` or `themes/vela-night-color-theme.json` changes, copy it unchanged to `website/.vitepress/code-themes/vela-day.json` or `website/.vitepress/code-themes/vela-night.json` in Vela IRC, in a pull request there. `cmp` confirms the copies match.

## Rules That Always Apply

- **Ask before changing how the themes look.** Any color, syntax role, font style or new theme is the maintainer's call. Propose options with screenshots of the affected themes in VS Code, dark and light, in an issue or a draft pull request, and let the maintainer pick. Rebuilding from an approved change to Vela's theme files is fine; say what changed.
- **The contrast targets are the maintainer's call,** and match Vela's own. `scripts/contrast.mjs` shares no code with `scripts/build.mjs` on purpose, so it checks the output rather than the generator's math: keep them apart.
- **Capital Case** for headings and theme names: "Colors and Contrast", "Vela Night High Contrast".
- **No analytics, telemetry or tracking,** ever. The extension is theme files only.
- **No one else's files.** Vela's colors began with Mattia Astorino's Material Theme, credited in the README. Vela Theme contains none of its files, or any other theme's.
- **Never put tokens or secrets** in the repository, its issues or its commits.

## Git and Pull Requests

- **`main` is what's published.** Work on a branch and open a pull request against `main`.
- **Commit subjects** say what changed, for a person reading the log. A release's commit leads with its version: "1.1.0: Vela Night at 226°, a deeper Vela Midnight".
- **No tool credits** in commits or pull requests: no co-author trailers for AI tools, no "generated with" lines. The README says once that Vela Theme was made with the help of AI.
- **Coding agents:**
  - Never force-push. Push to `main` only when the maintainer asks, and never push tags unasked: a `v*` tag publishes.
  - The only workflow is Publish, so pushing a branch runs no CI. Run `npm run check` before pushing, and if a push does start a run, check it with `gh run list` and fix or explain a failure.

## Maintainer Only

Contributors and agents don't do these unless the maintainer asks.

- **Releases.** Pushing a version tag such as `v1.1.0` runs the Publish workflow: it runs the check, packages the extension, and publishes it to the VS Code Marketplace and Open VSX. The workflow can also be run by hand, for one registry or both.
- **Publishing credentials** never go in files. The Marketplace trusts this repository's workflow through Trusted Publishing, with no token, and the Open VSX token is the `OVSX_PAT` secret in the repository's GitHub settings.

## Where to Read More

| For | Read |
| --- | --- |
| The themes, their colors, contrast and credits | [README.md](README.md) |
| What changed in each version | [CHANGELOG.md](CHANGELOG.md) |
| How each color is derived | The comments in [scripts/build.mjs](scripts/build.mjs) |
| What the check checks | The comments in [scripts/contrast.mjs](scripts/contrast.mjs) |
| Publishing | [.github/workflows/publish.yml](.github/workflows/publish.yml) |
| Vela's theme files and their format | Vela's [themes guide](https://github.com/r3volution11/Vela-IRC/blob/main/docs/THEMES.md) and [built-in themes](https://github.com/r3volution11/Vela-IRC/tree/main/Packages/VelaKit/Sources/VelaTheme/BuiltInThemes) |
| Contributing to Vela | Vela's [CONTRIBUTING.md](https://github.com/r3volution11/Vela-IRC/blob/main/CONTRIBUTING.md) |
