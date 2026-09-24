# Deploy the prototype on Render

This deploys a **public demo**, not a live booking business. No real payment provider is connected.

## Prepare

- Verify `smile-plzz/HaorBoard` has `render.yaml` at its root.
- Review the price of a **paid Starter web service with a persistent disk**. Free Render web services cannot attach persistent disks and lose local database writes on restart.
- Prepare a long private `ADMIN_PASSWORD`; do not commit it or publish it in screenshots.

## Blueprint setup

1. In Render, create a **Blueprint**, connect `smile-plzz/HaorBoard`, and select its root `render.yaml`.
2. Review the resource plan and price before applying.
3. Enter `ADMIN_PASSWORD` when prompted. Render generates `SESSION_SECRET`. The Blueprint sets `NODE_ENV=production` and `DATA_DIR=/var/data`.
4. Wait for the `/api/health` check, then open the assigned `onrender.com` address.

## If you created a Web Service manually

The Blueprint's `envVars` and disk settings are **not applied** to a Web Service created directly from the repository. A manual service may use `yarn` and `yarn start`; these commands work for this project. Configure the following in **Render → your service → Environment**:

| Key | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `ADMIN_PASSWORD` | A long, unique secret that you keep private |
| `SESSION_SECRET` | A separate random secret of at least 32 bytes |
| `DATA_DIR` | `/var/data` if you attached a disk there |
| `SEED_DEMO_DATA` | Optional: `false` to start a **new empty database** without sample listings |

You can generate a value for `SESSION_SECRET` locally with `openssl rand -base64 32`; paste the result into Render's environment settings, **never into the repository or a chat message**. Save the variables and redeploy the latest `main` commit. Both secrets are required whenever `NODE_ENV=production`.

If you want to test the Nautilus concept, leave `SEED_DEMO_DATA` unset. Setting it to `false` later does not delete any existing sample boats or dates from the persistent database.

For durable sample bookings, upgrade the Web Service to a paid plan and attach a persistent disk with mount path `/var/data` before using `DATA_DIR=/var/data`. A free service without a disk can run the demo using its default local `data/` directory, but bookings will disappear on restart or redeploy. If you are remaining on the free plan, do not set `DATA_DIR=/var/data` and treat all state as disposable.

`.node-version` pins Node 24.19.0; a `NODE_VERSION` override in Render takes precedence. SQLite writes to `/var/data/haorboard.sqlite` on the mounted disk. Health indicates that the server responds, not that the product is ready for real bookings.

## Smoke checks

1. Homepage says **Preview experience** and shows sample boats.
2. Choose a date and room. A checkout hold should temporarily make that room unavailable elsewhere.
3. Complete **sample** checkout, note its sample ID, and verify the room remains unavailable on refresh.
4. Log in at `/owner`; confirm the booking appears and try a room block or offer.
5. In **Manage boats & rooms**, add a test boat and cabin. Add a departure, override its room rate and verify the public total changes. Close that departure and verify checkout cannot confirm it.
6. Restart or redeploy after confirming disk attachment; the sample booking should persist.

Run `npm test` locally to check inventory concurrency. Never enter card data or invite customers to book this demo.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Service exits | Both `ADMIN_PASSWORD` and `SESSION_SECRET` exist |
| Bookings disappear | Paid instance, attached disk and `DATA_DIR=/var/data` |
| Wrong Node version | `.node-version` and any `NODE_VERSION` override |
| Owner login fails | Actual secret in Render environment settings |
| No real trips | Expected: the three generic boats are fictional, and Nautilus dates and rooms are illustrative |

References: [Render Blueprints](https://render.com/docs/blueprint-spec), [persistent disks](https://render.com/docs/disks), [Node version priority](https://render.com/docs/node-version). Settings checked September 2026; confirm current pricing before creating paid resources.
