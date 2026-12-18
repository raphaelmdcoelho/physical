# Deploy to the VPS

Physcal runs as one container on the VPS. [`rabb-reverse-proxy`](https://github.com/raphaelmdcoelho/rabb-reverse-proxy) owns ports 80 and 443 and sends `physcal.rabb.com.br` to it over the Docker network `edge`; [Garmr](https://github.com/raphaelmdcoelho/garmr) signs people in.

```
internet -> Caddy (80, 443) -> edge network -> physcal:3000   (physcal.rabb.com.br)
                                                 \-> Garmr at https://auth.rabb.com.br/oidc (sign-in)
```

A push to `main` runs the tests and the build (`.github/workflows/ci.yml`). If they pass, the job sends the checked-in files to `/opt/physcal/app` over SSH and runs `docker compose up -d --build --wait` with `docker-compose.yml` and `docker-compose.prod.yml`. `--wait` fails the job if the new container does not become healthy. Without the VPS secrets the job only warns and deploys nothing.

## First time, in this order

1. **DNS**: an A record for `physcal.rabb.com.br` pointing at the VPS.

2. **Garmr** (admin screens at `https://auth.rabb.com.br/admin`):
   - Client Apps: register **Physcal** with the redirect URL `https://physcal.rabb.com.br/auth/callback`, the **login URL** `https://physcal.rabb.com.br/auth/login` (the Launcher opens Physcal there, so Garmr, not an old cookie, decides who is signed in) and the **logout URL** `https://physcal.rabb.com.br/auth/backchannel-logout` (Garmr calls it when someone signs out). Copy the client id and the secret; the secret is shown only once.
   - Access: tick Physcal for yourself and anyone else who should use it.

3. **On the VPS**:

   ```sh
   mkdir -p /opt/physcal/backups && chown 1000:1000 /opt/physcal/backups   # the app runs as uid 1000
   cat > /opt/physcal/.env <<'ENV'
   PHYSCAL_PUBLIC_URL=https://physcal.rabb.com.br
   GARMR_ISSUER=https://auth.rabb.com.br/oidc
   GARMR_CLIENT_ID=...
   GARMR_CLIENT_SECRET=...
   PHYSCAL_BACKUPS=/opt/physcal/backups
   ENV
   chmod 600 /opt/physcal/.env
   ```

   The deploy never overwrites this file; the job fails if it is missing. Create the `edge` network if it does not exist (`docker network create edge`); the deploy also does this.

4. **GitHub secrets** in this repository (the same values the proxy repo uses): `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`, `VPS_USER`, `VPS_HOST`, `VPS_PORT`.

5. **The proxy**: put `PHYSCAL_DOMAIN=physcal.rabb.com.br` in `/opt/rabb-reverse-proxy/.env` on the VPS, then merge the proxy repo's pull request that adds `sites/physcal.caddy`. Do the `.env` first: without it the proxy's config is invalid and its deploy refuses to reload.

6. **Deploy Physcal**: run the workflow from the Actions tab, or push to `main`.

7. **Check**: open `https://physcal.rabb.com.br`, sign in through Garmr, fill in the profile, and add a reading. Then, in `/opt/physcal/app`, `docker compose --env-file /opt/physcal/.env -f docker-compose.yml -f docker-compose.prod.yml ps` should show `healthy`.

## Moving your old data

On the old site (GitHub Pages) your data is in the browser. Use its **Export** button to download a file, then on the new site use **Import** and choose that file. Importing the same file again changes nothing.

## Things to know

- **Changing `.env`**: edit it on the VPS, then run `docker compose --env-file /opt/physcal/.env -f docker-compose.yml -f docker-compose.prod.yml up -d` in `/opt/physcal/app`.
- **Garmr outage**: signed-in people stay signed in (sessions are Physcal's own, 7 days); nobody can sign in until Garmr is back.
- **Signing out of Garmr** ends that person's Physcal sessions at once (Garmr calls the logout URL). If Physcal was down at that moment, the session lapses within 7 days, but opening Physcal from the Launcher still starts a fresh sign-in.
- **Revoking Access in Garmr** stops new sign-ins at once but does not end an existing Physcal session; it lapses within 7 days.
- **No rollback step**: if the new container does not become healthy, the job fails but the container is not stopped, and it may keep taking requests. Look at its logs (`docker compose ... logs physcal`), then fix and push again, or check out the previous commit and run the workflow.
- **Backups**: see `backup.md`, which also covers restoring on the VPS. Copy them off the VPS yourself.
