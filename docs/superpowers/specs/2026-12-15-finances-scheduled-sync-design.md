# Finances scheduled sync (#21)

**Why:** balances and movements should stay current without pressing a button, and the card settlement (#18) and alerts (#19) issues need fresh data.

## Approaches

- **Vercel Cron calling a protected route (picked):** the app already deploys there, so no new service.
- GitHub Actions on a schedule: keeps the secret in a second place.
- Scheduler inside the app: doesn't suit serverless.

## Decided with the user

- `GET /api/finances/sync` runs at 06:00 and 18:00 UTC, protected by `CRON_SECRET`.
- It syncs every active, unexpired connection with the existing `syncConnection`, one at a time. One failing bank does not stop the rest.
- "Sincronizar ahora" and its action are removed.
- When a bank's sync fails twice in a row, its owner gets an email. A single failure sends nothing.
- The bank picker opens with Spain selected, or all countries if the list has no Spanish banks.

## Builder's calls

- **One email per streak of failures.** A successful sync resets the streak. If sending fails, the next failed run tries again.
- The initial import counts as a sync, so a failed import plus a failed first run sends the email.
- The email is in Spanish, plain text, and names the bank and links to its page. It leaves out the bank's error text, which can contain account names.
- Connections synced in the last hour are skipped, so a cron delivered twice does not count as two failures or spend the banks' request limits.
- Expired consents are skipped and send no email: that reminder belongs to #22 and #19.
- The new columns are not in the shared column list, because previews run on the production database before the migration does.

## Tasks

1. Migration `031` and repository functions: failure streak, connections to sync, notice state.
2. `syncAllConnections` service with the failure email.
3. `/api/finances/sync` route and `vercel.json`.
4. Remove the manual button, action, styles and messages.
5. Spain as the default country.
6. README: `CRON_SECRET`.
