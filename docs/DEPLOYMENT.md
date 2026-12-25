# Deployment (Render)

## Before real operators register

The database and, by default, the photographs are files. They survive restarts **only** on a paid instance with a
persistent disk. On a free instance every account, listing and photograph is lost on restart.

The service at `haorboard.onrender.com` showed freshly generated seed dates on 25 December 2026, which suggests it
is running without a disk. Check **Render → service → Disks** before merging.

## Settings

| Variable | Needed | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `production` | Secure cookies, HSTS, demo data off |
| `SESSION_SECRET` | required | Keys the anonymous visitor hash. The service will not start without it |
| `DATA_DIR` | `/var/data` | Mount path of the disk |
| `ADMIN_PHONE`, `ADMIN_PASSWORD` | first start | Creates the first administrator (8+ character password) |
| `PUBLIC_BASE_URL` | recommended | For example `https://haorboard.onrender.com` |
| `SEED_DEMO_DATA` | optional | `true` shows labelled demonstration listings in production |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_URL`, `S3_REGION` | optional | Photographs in a bucket instead of on the disk |

The existing service has no `ADMIN_PHONE`. Add it, or the site will run with no administrator and log a warning.

## Photographs in a bucket (optional)

Cloudflare R2 or any S3-compatible service works. `S3_ENDPOINT` is the API address, `S3_PUBLIC_URL` is the public
address the bucket serves files from, and the key needs write and delete access to that bucket only. Set the bucket
up before operators upload: photographs already on the disk are not moved automatically.

## Preview before production

`main` deploys the live site, so preview the branch in a second service. A free instance is enough for looking
around: it has no disk, so everything typed into it is lost on restart.

1. Push the branch to GitHub.
2. In Render, choose **New > Web Service**, pick this repository and the branch `feat/discovery-platform`.
3. Build command `npm install`, start command `npm start`, instance type **Free**, health check `/api/health`.
4. Environment: `NODE_ENV=production`, `SESSION_SECRET` (a long random value), `ADMIN_PHONE`,
   `ADMIN_PASSWORD`, `SEED_DEMO_DATA=true`. Do not set `DATA_DIR`.
5. Run the smoke checks below, except the redeploy check. Delete the service when you are done.

## Client addresses

Rate limits and view counts use `CF-Connecting-IP`, which Cloudflare (in front of Render) sets. On a host without
Cloudflare that header can be forged by clients, so change `ip` in `src/http/app.js` first. This has not been
confirmed on a running deployment: after the first deploy, check that ten wrong passwords for one number lock that
number only, and that another network can still sign in.

## Smoke checks

1. `/api/health` returns `{"ok":true}`.
2. Home and `/boats` load; filters change the results.
3. Register an operator, add a boat with a cabin, price and photograph, and submit it.
4. Sign in as administrator at `/admin` and approve it. It appears publicly.
5. On a phone, Call and WhatsApp open with the operator's number.
6. Redeploy and confirm the listing and photograph are still there.

## Backups

Copy `/var/data` on a schedule (Render disk snapshots, or download `haorboard.sqlite` after
`VACUUM INTO`). The migration writes one snapshot before changing a prototype database; that is not a backup plan.

## Rollback

Deploying the previous `main` commit restores the prototype code, but it cannot read the migrated database.
Restore the `backup-before-discovery-*.sqlite` snapshot as `haorboard.sqlite` first.

## Administrator access

To create or reset an administrator from a shell: `ADMIN_PHONE=... ADMIN_PASSWORD=... npm run admin`.
