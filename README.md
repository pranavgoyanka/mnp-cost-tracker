# Wedding Masterfile

A shared wedding-planning tracker (venue, photography, make-up, each ceremony, to-dos, costs and advances).
Anyone with the link **and the shared password** can view and edit. The very first person to open the
app chooses the password. Everyone after that is asked for it once per browser; a sign-in cookie then
keeps them signed in for a year.

Changes are saved to a shared Postgres database (Neon) and other open tabs pick them up within ~5 seconds.

## Deploy to Vercel

1. **Import the repo** at <https://vercel.com/new>. Framework preset: **Other**. No build command is needed
   (static files are in `public/`, serverless functions in `api/`).
2. **Add storage:** in the project, open **Storage → Create Database → Neon (Serverless Postgres)**
   from the Marketplace (the free plan is plenty) and connect it to the project. This adds the
   `DATABASE_URL` environment variable automatically. The app creates its tables itself on first use.
3. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables take effect.
4. **Open the app right away and choose the password.** Until someone does, whoever opens the URL first
   gets to choose it, so do this before sharing the link. Then share the URL and the password.

### Changing or resetting the password

In the Neon console (Vercel → Storage → your database → Open in Neon → SQL Editor), run:

```sql
DELETE FROM wm_meta WHERE key = 'auth';
```

Your planner data is kept; the next person to open the app chooses a new password and everyone else is
signed out (within about 5 minutes).

Optional: setting an `APP_PASSWORD` environment variable fixes the password from the server side instead,
and disables the first-visitor setup.

### Is the data safe long-term?

- Redeploys never touch the data: it lives in Neon, separate from the code.
- Neon's free plan does not delete or pause projects for inactivity. The database just sleeps after
  5 idle minutes and wakes on the next visit (the first load after a sleep takes a second or two longer).
- The free plan includes a monthly allowance of compute time. To keep well inside it, open tabs stop
  checking for updates after 3 minutes without interaction (and while hidden), so the database can sleep.
- Don't delete the Neon database or remove the Neon integration from Vercel, which can delete it.

## How it works

| Path | What it does |
| --- | --- |
| `public/index.html` | Page markup and styles, plus the password screen |
| `public/boot.js` | Shows the password screen or loads the app; talks to the API and polls for changes |
| `public/app.js` | The planner itself |
| `api/setup.js` | Lets the first visitor choose the password (only while none is set) |
| `api/login.js` | Checks the password and sets an HttpOnly sign-in cookie |
| `api/session.js` | Tells the page whether the browser is signed in |
| `api/data.js` | Reads all pages / saves one page (requires the cookie) |

The chosen password is stored only as a salted scrypt hash (row `auth` in `wm_meta`). Data is stored as one JSON
document per section in the table `wm_docs`, with a change counter (row `ver` in `wm_meta`) so polling is a
single cheap read when nothing changed. If two people edit the *same section*
at the same moment, the last save wins.

## Run locally

```bash
npm i -g vercel
vercel link && vercel env pull .env.local
vercel dev
```
