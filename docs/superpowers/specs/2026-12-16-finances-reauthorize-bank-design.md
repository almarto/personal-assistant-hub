# Finances: re-authorize a bank (#22)

**Why:** a bank's consent lasts 90 days at most. Once it expires, the bank stops syncing without any notice, the picker shows it as connected, and the only way out is deleting its data.

## Approaches

- **Put the new authorization's `state` on the existing connection (picked):** the callback already matches by `state`, so the new session lands on the same row. Abandoning the process at the bank changes nothing.
- A pending connection that replaces the old one on success: shows up under "Conexiones pendientes" and needs a merge step.
- A separate table of authorizations: cleaner history that nothing needs yet.

## Decided with the user

- A "Reautorizar" button on the bank's page, for the same bank and account type.
- Accounts are matched by `identification_hash`, so balances and movements stay attached.
- An account missing from the new session keeps its history, stops syncing and leaves the totals.
- One reminder email 7 days before expiry, from the scheduled job, with a link to the bank's page.

## Builder's calls

- The button shows when the consent is expiring or expired, when the last sync failed (banks can end a consent early), and when an account has no access, so that it can be restored.
- `bank_accounts.uid` is NULL for an account outside the current session. Its pending movements are deleted, since nothing would ever settle them.
- Accounts sharing a hash are told apart by currency, and never matched when both currencies are known and differ. Without a hash match, `uid` is used.
- Authorizing with a different bank login is not blocked: its accounts are added and the old ones lose access. Re-authorizing with the right login restores them.
- The old session is not revoked. It ends by itself, and at some banks (Redsys) the new one already replaces it. Its id is kept, and deleting the bank's data revokes it.
- The new session and its accounts are saved in one transaction. If that fails the connection stays as it was, and the new session is revoked.
- Starting again before finishing reuses the same `state`, so a second tab does not break the first.
- When the bank rejects a long period (`WRONG_TRANSACTIONS_PERIOD`), the sync asks for the last 89 days and then 30. Older movements in the gap are not imported.
- Banks already expired when this ships also get the email, worded as expired. If sending fails, the next run tries again. A new authorization resets the reminder.
- Reminders go out before the sync, and a failure in them does not stop it.
- **Movement keys prefer `entry_reference` over `transaction_id`.** Enable Banking documents the first as stable across sessions and the second as able to change on every request, so re-reading the overlap could duplicate movements. Stored keys are not rewritten: the old code still runs while a deployment builds and would insert copies. Instead, an insert skips movements already stored under an `id:` key with the same `entry_reference`. Movements without `entry_reference` keep their current key.

## Tasks

1. Migration `032` and dedupe key order.
2. Match accounts to a new session; skip accounts without access in sync and totals.
3. `reauthorizeConnectionAction` and the callback.
4. Reminder email in the scheduled job.
5. Button, "sin acceso" note and EN/ES messages.
