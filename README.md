# PRESENTASI GAM, editorial arsip rebuild

Drop-in replacement for the original two-file site. Same Firebase project,
same `subjects` and `presentations` collections, same document fields, so
existing slides and admin accounts keep working.

## Files

- `index.html`, page structure and all styles. No Tailwind CDN, no icon font.
- `app.js`, catalog, search, filters, auth, upload, and matkul admin.
- `DESIGN.md`, the direction and rules this rebuild follows.
- `preview-*.png`, screenshots taken during verification with sample
  data standing in for Firestore, because the build machine could not
  reach Google services.

## Deploy

Replace `index.html` and `app.js` in the repository with these two files,
commit, and push. Nothing else changes. `DESIGN.md` is optional in the repo
and recommended, it is the direction source for future UI work.

## What changed

- Catalog is an index, not cards. The pertemuan number is the call number.
- One search box, Ctrl+K or Cmd+K focuses it.
- Pertemuan rail, 1 to 16, filters the catalog. Matkul filter shows counts.
- Sort by newest, pertemuan, or title.
- Loading, empty, and error states, with retry. If Firebase cannot load,
  the page says so instead of spinning forever.
- Counts and latest date are computed from real data. No hardcoded status.
- Titles render as text, never HTML. Only http and https links open.
- Dialogs close with Escape, focus is visible, targets are at least 44px,
  text passes WCAG AA contrast on the paper background.
