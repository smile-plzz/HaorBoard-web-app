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

`.node-version` pins Node 24.19.0; a `NODE_VERSION` override in Render takes precedence. SQLite writes to `/var/data/haorboard.sqlite` on the mounted disk. Health indicates that the server responds, not that the product is ready for real bookings.

## Smoke checks

1. Homepage says **Preview experience** and shows sample boats.
2. Choose a date and room. A checkout hold should temporarily make that room unavailable elsewhere.
3. Complete **sample** checkout, note its sample ID, and verify the room remains unavailable on refresh.
4. Log in at `/owner`; confirm the booking appears and try a room block or offer.
5. Restart or redeploy after confirming disk attachment; the sample booking should persist.

Run `npm test` locally to check inventory concurrency. Never enter card data or invite customers to book this demo.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Service exits | Both `ADMIN_PASSWORD` and `SESSION_SECRET` exist |
| Bookings disappear | Paid instance, attached disk and `DATA_DIR=/var/data` |
| Wrong Node version | `.node-version` and any `NODE_VERSION` override |
| Owner login fails | Actual secret in Render environment settings |
| No real trips | Expected: all seed listings are fictional |

References: [Render Blueprints](https://render.com/docs/blueprint-spec), [persistent disks](https://render.com/docs/disks), [Node version priority](https://render.com/docs/node-version). Settings checked September 2026; confirm current pricing before creating paid resources.
