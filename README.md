# Perry's Training Log Website

A responsive browser-based conversion of the original Excel training log.

## Included

- Athlete and coach views
- Weekly workout planner using the original Log/Plan columns C–I
- Multiple athletes
- Planned-versus-completed tracking
- Workout completion form
- Recovery data (sleep, HRV, feeling)
- 52-week master plan imported from the workbook
- Analytics and JSON export
- Browser-local data storage

## Open locally

Because the website loads its seed data from a JSON file, run it through a small local server rather than double-clicking `index.html`.

### Mac or Windows with Python

1. Open Terminal or Command Prompt in this folder.
2. Run:

```bash
python3 -m http.server 8080
```

3. Open `http://localhost:8080` in a browser.

## Deploy

Upload this folder to Netlify, Vercel, Cloudflare Pages, or GitHub Pages. No build command is required; the publish directory is the project root.

## Data note

This version stores changes in the current browser using `localStorage`. It is ideal as a deployable prototype. A production multi-user version should connect the same interface to Supabase or another hosted database and add authenticated coach/athlete accounts.
