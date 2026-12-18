# Sign in through Garmr, store data in SQLite, serve from the VPS

Physcal moves from a static GitHub Pages site with browser-only storage to one Node/TypeScript container on the VPS: it serves the SPA and a JSON API, keeps data in SQLite, and lets Garmr handle sign-in. The server runs the OIDC code+PKCE flow as a confidential client and sets a session cookie, because a browser app cannot hold Garmr's client secret. Users are keyed by Garmr's subject id. The container joins the `edge` network behind `rabb-reverse-proxy` at its own hostname.

## Consequences

- Physcal's own accounts and password hashing are gone; Access to Physcal is granted in Garmr.
- Logging out of Physcal does not end the Garmr session. The other way round works: Garmr tells Physcal (`/auth/backchannel-logout`) when someone signs out, and the Launcher opens Physcal through `/auth/login`, so a leftover Physcal cookie can never show one person another's account.
- Data now lives in one SQLite file on the VPS and needs its own backup.
- Physcal is no longer deployable without the VPS, Garmr and the proxy being up.
