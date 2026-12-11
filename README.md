# Vela Theme

The color themes of [Vela IRC](https://velairc.app), for Visual Studio Code: night blues with a bright cyan accent, light partners for the day, and two high-contrast themes.

## The Themes

- **Vela Night**: night-blue surfaces and a bright cyan accent. Vela's own, and its default dark theme.
- **Vela Midnight**: deep blue-black surfaces, a cyan accent and a green cursor.
- **Vela Twilight**: dusky blue surfaces, a cyan accent, and lavender for highlights and the cursor.
- **Vela Day**: clear blue-white surfaces and a deep cyan accent. Vela Night's partner for the day.
- **Vela Noon**: crisp white surfaces, blue-black text and a green cursor. Vela Midnight's partner.
- **Vela Dawn**: soft lavender-tinted light, with lavender for the cursor. Vela Twilight's partner.
- **Vela Night High Contrast**: near-black surfaces, bright text, a vivid cyan accent and borders on everything.
- **Vela Day High Contrast**: white surfaces, near-black text, a deep cyan accent and borders on everything.

## Choosing a Theme

Open the Command Palette (⇧⌘P on a Mac, Ctrl+Shift+P elsewhere), run **Preferences: Color Theme**, and pick a Vela theme. ⌘K ⌘T (Ctrl+K Ctrl+T) opens the same list.

## Colors and Contrast

Syntax colors follow Palenight's roles: purple keywords, blue functions, green strings, orange numbers, yellow types, red tags and errors, and cyan operators. Each theme takes them from its own nick colors, and the terminal takes its 16 colors from the theme's IRC colors.

Editor text has at least 7:1 contrast. Syntax colors, comments and interface text have at least 4.5:1. In the high-contrast themes, everything has at least 7:1.

## Credits

Vela's colors began with the [Material Theme](https://www.vira.build) by [Mattia Astorino](https://github.com/equinusocio), Palenight above all: Vela Night is Palenight's depth turned toward blue, and its syntax colors follow Palenight's roles. Thank you, Mattia. Material Theme lives on as [Vira Theme](https://www.vira.build). Vela Theme isn't affiliated with or endorsed by Material Theme or Vira Software, and contains none of their files.

## Building

The themes are generated from Vela's own theme files. `npm run build` regenerates them from a checkout of [Vela IRC](https://github.com/r3volution11/Vela-IRC) in a folder named `Vela IRC` beside this one, or from the folder `VELA_THEMES_DIR` names, and `npm run check` validates every color and checks its contrast. [AGENTS.md](AGENTS.md) lists the rules for changes, for people and coding agents alike.

## License

[MIT](LICENSE)

---

<sub>Vela Theme was made with the help of AI. Its source is open, so anyone can see exactly how the colors are made.</sub>
