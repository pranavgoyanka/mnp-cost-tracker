# Wedding Masterfile

A shared wedding-planning tracker (venue, photography, make-up, each ceremony, to-dos, costs and advances).
Anyone with the link **and the shared password** can view and edit. The very first person to open the
app chooses the password. Everyone after that is asked for it once per browser; a sign-in cookie then
keeps them signed in for a year.

Changes are saved to a shared Redis database and other open tabs pick them up within ~5 seconds.

## Deploy to Vercel

1. **Import the repo** at <https://vercel.com/new>. Framework preset: **Other**. No build command is needed
   (static files are in `public/`, serverless functions in `api/`).
2. **Add storage:** in the project, open **Storage → Create / Connect Database → Upstash (Redis)**
   from the Marketplace (the free tier is plenty) and connect it to the project. This adds the
   `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables automatically.
   (`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` also work if you create the database on upstash.com yourself.)
3. **Redeploy** (Deployments → ⋯ → Redeploy) so the new variables take effect.
4. **Open the app right away and choose the password.** Until someone does, whoever opens the URL first
   gets to choose it, so do this before sharing the link. Then share the URL and the password.

### Changing or resetting the password

In the Upstash console (Vercel → Storage → your database → Open in Upstash → Data Browser), delete the
key `wm2:auth`. Your planner data is kept; the next person to open the app chooses a new password and
everyone else is signed out (within about 5 minutes).

Optional: setting an `APP_PASSWORD` environment variable fixes the password from the server side instead,
and disables the first-visitor setup.

### Will Redis evict the data?

No. Upstash databases do not evict keys unless you turn on the **Eviction** option in the database
settings (it is off by default; leave it off), the keys here have no expiry, and Upstash persists data to
disk. The whole planner is a few hundred KB at most, far below the free tier's storage limit.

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

The chosen password is stored only as a salted scrypt hash (key `wm2:auth`). Data is stored as one JSON document per section in the Redis hash `wm2:docs`, with a version counter
`wm2:ver` so polling is a single cheap read when nothing changed. If two people edit the *same section*
at the same moment, the last save wins.

## Run locally

```bash
npm i -g vercel
vercel link && vercel env pull .env.local
vercel dev
```
