# Cost model for one base user (first estimate, 2026-12-03)

Answers part of `q_cost_per_user` (`in_1829`). **Every figure is an estimate from web-search results (vendor price pages seen only as search snippets, none opened in full) or an assumption of the AI's.** The usage and support numbers are guesses, not measurements. Re-check each price on the vendor's page before relying on it. The question stays open until real usage and a quote from the payment provider replace the guesses.

Cost bands are those of `docs/business/decision_worksheet.md` (share of the plan price per active user per month: 0 under 1 %, 1 is 1 to 5 %, 2 is 5 to 20 %, 3 is 20 to 50 %, 4 over 50 %). Plan price $5 a month, or $49 a year ($4.08 a month).

## Prices used (searched, to be re-checked)

| Item | Figure | Status |
|---|---|---|
| Paddle (merchant of record: tax, invoices, chargebacks) | 5 % + 50¢ a sale; about 1.5 % more on international sales (one source); small-ticket sellers can ask for custom pricing | sourced, one aggregator view; Paddle's own page not seen in full |
| Stripe (we would be the seller and handle tax ourselves) | 2.9 % + 30¢; international and currency conversion adds up to about 2.5 % | sourced, competitor blogs |
| Lemon Squeezy | Same 5 % + 50¢ as Paddle. **One source says it shuts down on 2027-03-31 with sign-ups closed 2026-11-16; no second source: do not choose it until verified** | unverified |
| Cloudflare R2 storage | $0.015 per GB-month, no egress charge; $4.50 per million writes, $0.36 per million reads; a free monthly allowance | sourced |
| AWS Fargate on ARM | About $0.0324 per vCPU-hour and $0.00356 per GB-hour (may predate 2026); a Spot discount exists | sourced; no Hetzner price found |
| Supabase Pro (sign-in and database) | $25 a month with 100K monthly active users and 8 GB; $10 compute credit | sourced |

## Fixed monthly costs (do not grow with users at first)

| Item | Estimate |
|---|---|
| Sign-in and database (Supabase Pro) | $25 |
| One always-on small server task for jobs, so a job does not wait for a cold start (1 vCPU, 2 GB, ARM: 0.0324 + 2 × 0.00356 = $0.0395 an hour, about 730 hours) | $29 |
| Domain, email, error and uptime monitoring, backups | $20 to $50 (assumption) |
| **Total** | **about $75 to $105 a month** |

Not counted: the lawyer and patent attorney (`q_legal_review_before_launch`), the LLC's yearly fees, the founder's own time. **The fixed cost is covered by about 16 to 22 paying users on the monthly plan at $5**, before any variable cost; it is a break-even on infrastructure, not a living.

## What one $5 sale costs in payment fees

| Plan | Paddle | Stripe (tax handled by us) |
|---|---|---|
| $5 monthly | $0.75 = **15 %** (16.5 % international) | $0.445 = **8.9 %** (up to about 11 % international) |
| $49 yearly | $2.95 = **6.0 %** | $1.72 = **3.5 %** |

**The 50¢ part is the problem at $5:** a fixed fee is 10 % of the price by itself. Three ways to bring it down, none decided: push the yearly plan (the fee falls from 15 % to 6 %); ask Paddle for custom pricing for small tickets (they say it is possible); or use Stripe and take the tax work on (a tax-handling service, or registrations, is a cost and a legal burden not counted here, and `prin_tradeoff_order` exception 3 says upkeep is not scored, which is why it is named here). The merchant of record also keeps the human out of the tax filings; that is worth money and is the reason `dec_protection_stack` named one.

## Variable cost per user in a month (three guessed users)

Assumptions: a server job (a large rebuild, a big import, a mesh restore) runs about 2 to 3 minutes on 4 vCPU and 8 GB ARM, that is $0.158 an hour, about $0.005 a job; a route job (a toolpath, a casting form) about 15 minutes, $0.04 a job; storage includes saved versions; support is one ticket per 20 users a month at 10 minutes and $40 an hour ($0.33 per user); the trial costs $0.15 a person (compute, storage) and one in ten converts, so $1.50 per payer, spread over 12 months ($0.125 a month).

| | Light | Typical | Heavy |
|---|---|---|---|
| What they do | 5 jobs, 50 MB stored | 30 jobs, 0.5 GB | 200 jobs, 20 route jobs, 5 GB |
| Storage (R2) | $0.001 | $0.008 | $0.075 |
| Server jobs | $0.03 | $0.15 | $1.00 + $0.80 = $1.80 |
| Support | $0.05 | $0.33 | $0.66 |
| Trial, spread | $0.13 | $0.13 | $0.13 |
| **Variable, before fees** | **$0.21** | **$0.62** | **$2.67** |
| Fees, Paddle monthly | $0.75 | $0.75 | $0.75 |
| **Total, Paddle monthly** | **$0.96 = 19 %** | **$1.37 = 27 %** | **$3.42 = 68 %** |
| Total, Stripe monthly | $0.66 = 13 % | $1.07 = 21 % | $3.12 = 62 % |
| Total, Paddle yearly | $0.46 = 11 % of $4.08 | $0.87 = 21 % | $2.92 = 71 % |

Left out on purpose: **AI features** (no price found; the cost of a model call per action is the largest unknown and would need its own quota and the opt-in program of `dec_ai_training_opt_in`), sign-in beyond the included users, and the CDN (R2 and static hosting have no egress charge; the 7 MB compressed kernel is not a cost at this size).

## What this says

1. **Storage and bandwidth are not the cost.** A typical user's storage is under a cent a month. The size of the cloud allowance can be generous.
2. **The payment fee is the single biggest line for a light or typical user** (15 % of $5 on Paddle monthly), more than all the infrastructure. That puts a typical user in cost band 3 (20 to 50 %) on Paddle monthly and band 2 on Stripe or on a yearly plan. A yearly plan or a custom rate matters more than any hosting choice.
3. **A heavy server user is a blowout risk** ($3.42 on a $5 plan, band 4). The heavy figure is driven by route and import jobs, which is what `prin_carrot_no_stick` says gating is for: a monthly allowance of server jobs in the base, and more through a module (`dec_modules_model`), with no punishment. A rough guide for the allowance: the base's server-job allowance should cost us under about $0.50 a user at full use (about 100 short jobs or 12 route jobs).
4. **At 100 paying users on Paddle monthly** the month's books are about: income $500, fees $75, fixed $90, variable (a typical mix, $0.62) $62: **about $270 left**, not a living. At 1,000 users: $5,000, fees $750, fixed about $200 (more database and a second task), variable $620: **about $3,400**. The fixed costs matter only at the start; after a few hundred users the fee and the support dominate. These are not forecasts.
5. **The price holds, with conditions.** $5 can work if the base's server allowance is capped, the yearly plan is offered, and the fee is negotiated or the merchant of record is replaced. **Not a recommendation to announce it**: `in_1817` asks that the price is not locked before this question is answered, and the usage numbers are guesses. The founders' price lock is the hardest promise to take back, so it waits for measured usage from the first trial users.

## To make the estimate firm

- A real quote from Paddle for small tickets, and a read of their current fee page (international, PayPal and subscription surcharges are reported by competitors; unverified).
- Whether Lemon Squeezy is closing (one source). Skip it until checked.
- A measured server job: how long a 900-tooth gear rebuild, a large STEP import and a mesh restore take on a small ARM task, and the cost of an idle task.
- AI: the cost of one call per feature, and a quota.
- Support: the real number of tickets, once there are users.
- Trial: the real conversion and the real cost of a trial (and the abuse of a trial with no card).
