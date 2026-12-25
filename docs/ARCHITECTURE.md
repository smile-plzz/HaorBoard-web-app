# Architecture

One Node.js service with SQLite. No framework, no npm packages, no build step.

```
server.js              start-up and shutdown
src/config.js          environment settings
src/http/              router, request context, security headers, static files
src/auth/              password hashing (scrypt), sessions, rate limiting, first admin
src/db/                schema, migration from the booking prototype, reference and demo data
src/domain/            catalogue search, operator and admin logic, analytics
src/routes/            JSON API (api-*) and server-rendered pages (pages-*)
src/views/             escaping HTML templates, layout, pages
src/storage/           photographs on local disk or an S3-compatible bucket
public/                stylesheets, browser scripts, artwork
test/                  node:test suites
```

## Why this shape

- **Public pages are rendered on the server** so each boat has a real address that search engines and WhatsApp
  previews can read, and search works without JavaScript.
- **The operator and admin screens are small browser applications** over the JSON API.
- **SQLite** suits one instance with modest writes. Move to PostgreSQL only when more than one instance is needed.

## Security

- Individual accounts. Passwords are hashed with scrypt. Sessions are random tokens stored as hashes, in
  `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production).
- Writes require a same-origin request. JSON routes require `Content-Type: application/json`.
- Every operator record is loaded through the signed-in operator, so changing an id in a request finds nothing.
- A strict Content Security Policy: no inline scripts or styles.
- Uploads are checked by content, size-limited, and stored under random names.
- View and contact counts keep a keyed hash that changes daily, not the visitor's address.

## Limits

- Rate limits are kept in memory and reset on restart.
- No SMS or email, so phone numbers are not proven at registration (admin review covers publication) and
  password resets go through an administrator.
- One instance only: SQLite file and local photos are on one disk.
