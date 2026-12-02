---
name: pulso-visual-design
description: Use when creating or changing Pulso screens, layout, controls, color, type, charts, or responsive styling. Follow the existing athletic visual language in the app.
---

# Pulso visual language

Pulso should look like a personal training journal: bright, approachable, and grounded in navy, athletic blue, and cool neutrals. Avoid an aggressive bodybuilding aesthetic, clinical dashboards, decorative gradients, heavy shadows, and dense panels that compete with the user’s records.

## Existing design tokens

`dist/styles.css` is the source of truth. Reuse its custom properties and type before adding new values:

- Background `--bg` `#f4f6fa`; surfaces `--paper` `#fff`; navy text `--ink` `#19253b`; secondary text `--muted` `#53627a`; borders `--line` `#dce3ef`.
- Athletic blue `--accent` `#244bb8`, blue tint `--accent-tint` `#dbe5ff`, soft blue `--soft` `#eaf0ff`, restrained orange `--orange` `#df9b6c`, and secondary blue `--blue` `#8da5b8`.
- Body text uses DM Sans and display headings use Manrope. Both load through the stylesheet with system fallback behavior.
- Cards use the existing white surface, subtle border, generous internal spacing, and `--radius` of 20px. Preserve a clear hierarchy between page title, section title, short helper text, and data.

## Layout and interaction

- Keep desktop navigation and page composition consistent with the existing sidebar and content region. On small screens, respect the current compact layout and bottom navigation instead of shrinking desktop panels into a narrow column.
- Prefer existing buttons, cards, tags, form fields, and icon helpers over introducing parallel styles. Use the existing SVG icon system and the current Pulso mark.
- Keep form controls readable on phones. Existing input sizing and viewport behavior are deliberate; check surrounding mobile rules before changing them.
- The workout set editor is designed for one-handed use while tired. Show compact Carga, Reps, and RIR fields in each set; tapping a field opens a vertical, inertial scroll wheel in a modal bottom sheet on phones. The user should swipe to move directly through values (for example, from 10 kg to 100 kg), then confirm with Listo; do not require repeated increment clicks. Keep kg/lb selection inside the load picker, preserve empty values where supported, and keep generous targets for adding or removing a set.
- Use color as a signal alongside text, shape, or position. Preserve clear keyboard focus and readable contrast.
- Charts should answer a specific diary question and remain legible at mobile width. Don’t turn missing days into zero values simply to fill a chart.
- Avoid adding ornament that makes recording slower or obscures the data. Small illustrations can add warmth when they still explain the exercise at the size shown.

## Before editing

Inspect the relevant CSS and its rendered screen so the change fits the real component. Extend the existing tokens or component styles where possible; keep component specific additions local and responsive. If the change substantially alters the visual language, explain the decision in context instead of silently replacing the palette or typography.
