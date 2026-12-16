# TickNote agent rules

## Ship without PR

For this repository: after finishing code changes, **do not** open a pull request or wait on review. Push/merge directly to `master`, then deploy so `https://timeline.wangyang.wiki` reflects the change.

## Production deploy

- Host: env `VPS_HOST` (SSH as `root` with `VPS_SSH_PRIVATE_KEY`)
- App path: `/opt/ticknote-timeline` (not a git checkout; file copy of `server/`)
- Process: pm2 app `ticknote-timeline` (`ecosystem.config.cjs`, port `3015`)

Typical deploy from this repo:

1. Ensure `master` has the changes (`git push origin master`).
2. Sync `server/public` and `server/src` to `/opt/ticknote-timeline/` (keep `data/`, `.env`, `node_modules`).
3. `pm2 restart ticknote-timeline`.
4. Verify the live URL (homepage / API as needed).
