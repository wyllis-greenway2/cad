---
id: dec_accounts_and_entitlement
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2782, in_2783, in_2784
date: 2026-12-14
depends_on:
  - dec_base_plan_and_trial: the 14-day trial with no card and one trial per person are the terms this enforces
  - prin_work_never_hostage: a lapse is read-only with export, never a lockout, so entitlement gates making new work only
  - dec_server_is_home: the server holds the account and the models, so it is where entitlement can be checked
  - prin_carrot_no_stick: trial abuse meets friction and an offer first, not a wall
alternative_to:
---
# Accounts: the server decides entitlement; a second trial meets friction and an offer

Answers of the human (`in_2783`) to the AI's proposal (`in_2782`):

- **Entitlement is a server fact** (`trial_until`, `plan`, `paid_through`). The page never decides it. Making new work (a new step saved, a new project, server conversions) is checked on the server; open, view, history and export always work (`prin_work_never_hostage`).
- **Sign-in:** email with password, and magic links. **No Apple or Google sign-in** (`in_2783`).
- **Offline grace:** a signed token the browser keeps for **7 days**, so a bad connection does not lock out a paying person.
- **A second trial is met with friction and a gentle offer, never a hard block** (`in_2783`). Layers, cheapest first: a verified email, `+tag` and dot normalising, known disposable domains refused; a device id and network signals feeding a risk score, never a block alone; **phone verification only when the signals say suspicion** (`in_2783`); a repeat trial inherits nothing while the first account's projects stay, which is the honest reason to subscribe. The message is "you have had a trial before; subscribe or reopen that account", so a false positive (a family computer, a school network) costs a click.
- **Billing** through a merchant of record, which takes the tax, invoices and failed-payment retries; webhooks update the entitlement. Card data is never stored by us. **The provider is Stripe** (`in_2784`). Stripe is a payment processor, not a merchant of record: the company is the seller and owes the sales tax and VAT (`docs/business/cost_model.md`, `docs/business/growth_and_cashflow.md`; the earlier plan in `docs/business/launch_plan.md` was Paddle first because of the tax worry of `in_1830`). Stripe Tax can compute and file in places where the company is registered; registration and the terms are for the lawyer (`q_legal_review_before_launch`). Billing stays behind the thin interface of the launch plan, so the choice can be changed.
- **Not decided here:** shared accounts and teams (`q_shared_accounts_and_teams`); what ends the relationship after repeated trial farming (`q_enforcement_last_resort`).

## Rationale

A determined person can always make a new identity, and at $5 a month it is not worth chasing; the goal is a nuisance worse than the price, with no wrongly treated customer. The entitlement is on the server because anything on the page can be edited. The lapse stays read-only because the accepted principle says so. The funnel events of these steps (signup, first save, first export, trial end, convert, lapse) are the same event stream as `dec_feedback_and_friction`.
