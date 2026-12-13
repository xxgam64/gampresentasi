# PRESENTASI GAM, design direction

Direction source: awesome-design-md, Wired and Claude editorial DNA, adapted to
this product. No brand name, logo, copy, or proprietary asset is copied.
Filter on top: antislop during mode. Structure: hallmark Index-First.
Idea, from taste-skill: on this page, the pertemuan number becomes the
library call number, and the catalog reads as a daftar isi.
UX floor, from ui-ux-pro-max: contrast, touch targets, focus, states.

Audience: mahasiswa looking for a slide before class.
Use case: find and open the right pertemuan in seconds.
Tone: editorial.

## Tokens

- Paper: #F7F2E9. Raised paper: #EFE7D8. Ink: #1C1A17.
- Secondary ink: #4A443B. Muted ink: #6B6257. All pass WCAG AA on paper.
- Accent gold, kept from the original brand: #D4AF37 as fill only.
  Accent text uses #7A5E14, which passes AA on paper. Gold alone does not.
- Danger: #8C2F2F.
- Display face: Newsreader, roman only, never italic in headings.
- Text face: Plus Jakarta Sans. Two faces total, no monospace labels.
- Radius: 2px everywhere, a deliberate slight softening of the square
  editorial corner so controls read as touchable on phones.
- No gradients, no glow, no glass, no shadow on anything at rest.
  Shadow belongs to dialogs, which truly float.

## Rules applied

- No eyebrow badge, no capsule badge, no tiny uppercase labels.
- Sentence case labels at readable sizes. Body text is 16px and up;
  labels and meta sit at 13 to 15px, never below 12px.
- Rows, not identical cards. Hairlines only as index rules, the table
  convention taste-skill exempts.
- One search box. Cmd+K or Ctrl+K focuses it.
- Every number on the page is computed from Firestore data. No invented
  statistics, no hardcoded sync status.
- Loading, empty, and error states all exist, with a retry on error.
- Targets are at least 44px. Focus is visible, gold-ink on paper and
  gold on ink so it passes on both grounds.
- Theme is fixed light paper with dark rail and footer. The paper
  identity is the brand; no dark mode toggle by design.
- Slide titles and matkul names are rendered as text, never as HTML.
  Only http and https slide links are rendered as links.

## Dials

ENERGY 2, RHYTHM 2, MOTION 3, plus an owner-requested playful layer.
The owner asked three times for livelier motion (2026-12-13), so beyond
the state-explaining motion (entrance stagger, row arrival on filter,
count-up stats, ghost call-number following the pertemuan selection)
the page carries a curtain reveal once per session, a ticker of real
subjects, floating numerals, a cursor ring, confetti on pertemuan pick
and slide open, magnetic buttons, and a typewriter placeholder that
cycles real titles once. Guardrails from the 2026-12-13 full audit:
all of it off under prefers-reduced-motion, a visible "Jeda gerak"
pause toggle in the footer, animation loops that stop when idle, and
no row animation while typing in search. The live device is the
pertemuan rail, 1 to 16, filtering real data.
