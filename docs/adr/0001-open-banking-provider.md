# 0001. Open Banking provider for the finances app

- **Status:** Accepted
- **Date:** 2026-12-15
- **Discussion:** [#14](https://github.com/almarto/personal-assistant-hub/issues/14) (PRD and research)
- **Implemented in:** [#28](https://github.com/almarto/personal-assistant-hub/pull/28)

## Context

The finances app aggregates my bank accounts (balances and movements) in this self-hosted hub. It needs read-only account information (PSD2 AIS) for EU/Spanish banks, neobanks and brokers. The app must not store bank credentials, and the provider must be usable by an individual without a business contract or minimum fee.

## Decision

Use **Enable Banking** in **restricted production mode**: the production app links only the owner's own accounts, without a contract.

- Every bank I need is accepted by Enable Banking, and the consent flow was tested end to end with real banks.
- The provider sits behind an in-house interface in `src/lib/services/finances/`. Only that module talks to the Enable Banking API.
- App ID, private key and redirect URL are env vars (`ENABLE_BANKING_*`), so sandbox vs production, or a future provider change, is a configuration change plus a new adapter.

## Alternatives considered

| Provider | Why not |
|---|---|
| GoCardless Bank Account Data (ex-Nordigen) | New signups closed since July 2025. |
| Tink | No individual tier found; enterprise, quote-based pricing. |
| Yapily | Production access by contract only. |
| TrueLayer | Production access by contract only; opaque per-connection pricing. |
| Salt Edge | Reported plans from about $500/month. |
| Powens | Built for businesses; small Spanish coverage. |

Enable Banking was the only candidate with a documented contract-free path for personal use and a confirmed ISO/IEC 27001:2022 certification.

## Consequences

- **Single user only.** Restricted mode covers the owner's accounts. Opening the app to other people needs Enable Banking's production contract and brings GDPR obligations.
- **Terms can change.** Restricted mode is not a guaranteed long-term product, which is why the provider is kept behind an interface.
- **Periodic re-consent.** PSD2 consent lasts 90–180 days, and Spanish banks (Redsys) limit unattended refreshes, so the app syncs a few times a day and asks the user to re-authorize (#21, #22).
- **Account data only.** AIS gives accounts, balances and transactions. Broker securities positions may not be available; investment tracking may need manual or CSV input.
- **Sensitive data.** The app stores transactions and consent sessions. The private key stays out of the repo, and the repo is public.
- **Open checks** (non-blocking): pricing beyond restricted mode, SOC 2, regulator licence and broker positions are tracked in #57.
