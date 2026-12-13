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
- Radius: 2px everywhere. Editorial pages are square, not soft.
- No gradients, no glow, no glass, no shadow on anything at rest.
  Shadow belongs to dialogs, which truly float.

## Rules applied

- No eyebrow badge, no capsule badge, no tiny uppercase labels.
- Sentence case labels at readable sizes. Body text starts at 16px.
- Rows, not identical cards. Hairlines only as index rules, the table
  convention taste-skill exempts.
- One search box. Cmd+K or Ctrl+K focuses it.
- Every number on the page is computed from Firestore data. No invented
  statistics, no hardcoded sync status.
- Loading, empty, and error states all exist, with a retry on error.
- Targets are at least 44px. Focus is visible. Motion respects
  prefers-reduced-motion and only explains a state change.
- Slide titles and matkul names are rendered as text, never as HTML.
  Only http and https slide links are rendered as links.

## Dials

ENERGY 2, RHYTHM 2, MOTION 4. Lively but purposeful: staggered entrances,
catalog rows arriving in sequence on filter, count-up stats, a ghost
call-number behind the opening that follows the pertemuan selection,
and hover and dialog movement. Transform and opacity only, all of it
off under prefers-reduced-motion. The live device is the pertemuan
rail, 1 to 16, filtering real data.
