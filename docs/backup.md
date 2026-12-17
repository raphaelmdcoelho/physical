# Backup and restore

## What is backed up

The whole SQLite database: Users, sessions, Month Entries and Readings. Copies are plain SQLite files, one per UTC day, named `physcal-YYYY-MM-DD.db`. The newest 14 are kept; older ones are deleted. Files with any other name in the folder are never touched.

The copy is made by the running app (`VACUUM INTO`, a consistent snapshot), so nothing needs to be stopped. It is checked hourly: the first check after midnight UTC makes the day's copy, and a restart makes it if that was missed. Set `PHYSCAL_BACKUP_DIR` to turn it on; without it the app warns at startup and makes none. The compose file sets it to `/backups` and mounts `./backups` there.

## How much can be lost

One copy a day means the newest copy can be up to a day old: if the disk is lost in the evening, the changes made since the copy are gone. A copy holds what the database had when it was made, shortly after midnight UTC.

## Keep the copies private

Each copy contains Users' emails and live session tokens, so the app writes it readable by its owner only (mode 600). Treat the folder like a secret: copy it only to places you trust. Tokens in an old copy stop working once their sessions expire (7 days).

## Make the folder writable

The app runs as the `node` user (uid 1000). Create the folder before the first start, or Docker creates it owned by root and the app cannot write to it:

```sh
mkdir -p backups && chown 1000:1000 backups
```

## Copy backups off the machine

A backup on the same disk does not survive losing the disk. Copy the folder somewhere else yourself, as the user that owns it (uid 1000, since the files are mode 600), for example with `rsync -a vps:/opt/physcal/backups/ ~/physcal-backups/` from your own machine.

## Restore

On the VPS, run these from `/opt/physcal/app` and read `docker compose` as

```sh
docker compose --env-file /opt/physcal/.env -f docker-compose.yml -f docker-compose.prod.yml
```

and `backups` as `/opt/physcal/backups`. On your own machine, plain `docker compose` and `./backups` are right.

1. Stop the app: `docker compose stop`.
2. Put the chosen copy in place of the database. The live file is in the `physcal-data` volume as `/data/physcal.db`; remove its `-wal` and `-shm` files too:

   ```sh
   docker compose run --rm --no-deps -v /opt/physcal/backups:/b:ro --entrypoint sh physcal \
     -c 'rm -f /data/physcal.db-wal /data/physcal.db-shm && cp /b/physcal-YYYY-MM-DD.db /data/physcal.db'
   ```

   (Locally, use `-v "$PWD/backups:/b:ro"`.)

3. Start it: `docker compose up -d`. Migrations run at start, so a copy from an older version is brought up to date.

Sessions are in the database, so everyone stays signed in after a restore, or is signed out if the copy is older than their session.
