# Users, caps, profit and cash flow (first model, 2026-12-03)

Asked in `in_1830`. Builds on `docs/business/cost_model.md`. **A toy model: the growth, conversion, churn, mix and support numbers are assumptions, not data.** It shows which inputs matter, not what will happen. The script is `docs/business/growth_model.py` (plain arithmetic; run by hand, not a test). Re-run it when a number is replaced by a measurement.

## Outside figures used (searched, snippets only)

- **Trial to paid, no card required:** median 4 to 6 %, top quarter 10 to 15 % (Userpilot table); other sources give 8 % across all products (ChartMogul, B2B) and 18 % for opt-in trials (First Page Sage). **All are B2B software; consumer and hobbyist CAD may differ.** Card-required trials convert far more (25 to 35 % median) but `dec_base_plan_and_trial` chose no card, so expect the lower range.
- **Stripe Tax:** 0.5 % a transaction (no-code) or 50¢ (API), in places where we are registered; or a monthly plan from about $90. **Stripe Billing's own fee for subscriptions was not found** (0.7 % is general memory, unverified); it is included in the Stripe figures below as a worst case.
- **Churn:** nothing found for consumer or hobbyist subscriptions. 3, 5 and 7 % a month are guesses.

## Stripe against Paddle: is it much better for cash flow?

| Per paying user | Paddle | Stripe (+ Tax 0.5 % + Billing 0.7 %) |
|---|---|---|
| $5 monthly | $0.75 (15.0 %) | $0.51 (10.1 %) |
| $49 yearly | $2.95 (6.0 %) | $2.31 (4.7 %) |

Stripe saves about **$0.25 a user-month on monthly plans and about $0.05 on yearly ones** (blended 40 % yearly: $0.17). Against that it costs fixed money and time: tax registrations and filings (US states by their sales-tax rules for software; EU VAT through a one-stop scheme; others), an accountant or a filing service, and the chargeback and refund work. At an assumed $100 a month for that, **Stripe pays for itself only above about 400 monthly-plan payers, 600 with 40 % yearly, 900 with 70 % yearly.** In the model's middle case that point is reached around month 18 to 24; in the pessimistic case never. The cumulative cash after 36 months in the middle case is within about 5 % either way ($33k Stripe, $35k Paddle). **So: not much better, and worse at the start.** A merchant of record also takes the tax filing and liability off one person. Counting the human's time and the legal burden (`prin_tradeoff_order` exception 3, upkeep, unscored), the numbers favour **Paddle to begin, with a switch to Stripe considered once payers pass about 500** (and a custom Paddle rate for small tickets, which would delay the switch). Stripe's payouts are quick and Paddle's are reported to come monthly with a delay (general, unverified): a cash-timing point for the early months, worth confirming with Paddle. This is a recommendation, not a decision.

## How many users? Three scenarios (free of marketing spend, so organic only)

| | Pessimistic | Middle | Optimistic |
|---|---|---|---|
| Trial starts a month | 100, flat | 200, +5 % a month for 24 months | 500, +8 % a month for 24 months |
| Trial to paid | 4 % | 7 % | 12 % |
| Monthly churn | 7 % | 5 % | 3 % |
| Yearly share (revenue-smoothed) | 40 % | 40 % | 40 % |
| **Paying users, month 12** | 33 | 176 | 995 |
| **Month 24** | 47 | 411 | 3,200 |
| **Month 36** | 53 | 637 | 6,100 |

The steady state is simply trial starts × conversion ÷ churn (pessimistic: 4 ÷ 0.07 ≈ 57 payers). **Churn and the number of people who start a trial are what matter**; conversion matters equally, and none of the three is known. How trial starts come about (a forum, a video, word of mouth, the "get out of the trap" file import) is the unmodelled part and the first thing to learn.

## Profit and cash flow (Paddle, base allowances capped, monthly figures)

| | Pessimistic | Middle | Optimistic |
|---|---|---|---|
| Month 6: revenue / profit | $93 / **−$31** | $392 / $181 (46 %) | $1,905 / $1,299 (68 %) |
| Month 12 | $154 / $16 (10 %) | $814 / $500 (61 %) | $4,611 / $3,364 (73 %) |
| Month 24 | $218 / $67 (31 %) | $1,903 / $1,315 (69 %) | $14,809 / $11,125 (75 %) |
| Month 36 | $245 / $88 (36 %) | $2,951 / $2,136 (72 %) | $28,266 / $21,680 (77 %) |
| Cumulative cash, month 36 | $1.2k (still below zero until about month 20) | $35k | $309k |

Profit here is revenue less payment fees, variable cost (a mix of 60 % light, 30 % typical, 10 % heavy users), the trial cost ($0.15 a start), fixed cost ($90 a month plus $60 per 500 users). **It is before the founder's pay, marketing, the lawyer and patent attorney, the LLC, and income tax.** Read the percentage as a margin on what the product itself costs to run, not as a take-home. In the pessimistic case the product only just pays for itself and nobody is paid: a small base like that is a hobby, not a business; the middle case is a modest one-person income by year two ($1,300 a month profit before the founder's tax and costs).

**Cash timing:** a yearly sale brings 12 months of cash up front ($49 against $5), which helps the early months and lowers the fee. The model smooths it and so understates early cash; a push on the yearly plan is worth more to cash flow than a switch of processor.

## Caps: what the base needs so no user costs more than they pay

Per-user monthly cost ceilings if a user used every allowance (Paddle monthly, $5 price):

| Line | Allowance | Cost at full use |
|---|---|---|
| Payment fee | n/a | $0.75 |
| Storage | **10 GB** | $0.15 |
| Server jobs | **$0.50 of compute**: about 100 short jobs (a large rebuild, import, mesh restore of 2 to 3 min), or 12 route jobs (15 min), or a mix | $0.50 |
| Support | a heavy asker, 2 tickets | $0.66 (assumption) |
| **Worst case in one month** | | **$2.06 = 41 % of $5** |

**With these allowances no base user can cost more than the price: the worst user still leaves about $2.94 (59 %).** Without a compute cap a heavy user costs about $3.4 and the plan loses money on them. The cap changes the average little (variable cost $0.45 against $0.32 a user; margin about 3 points in the middle case): **its job is to bound the worst user, not to lift the average.** In `prin_carrot_no_stick` terms: the allowance is stated in the base, a user who reaches it is told how much is left and how to add more by a module (`dec_modules_model`), and is never cut off from work (`prin_work_never_hostage`: opening, editing, exporting do not use the allowance). A suggested shape: allowances are per month, counted in compute-seconds not in jobs (so a short job is cheap), shown in the app, with a few days' notice. Other caps that follow:

- **Trial:** a smaller allowance (a fraction of the base's, as the 14 days have no card behind them) and one trial per person (the card-less trial can be repeated with new emails: the abuse risk of `q_cost_per_user`).
- **AI features:** not modelled (no price found). Give them their own allowance, since one call can cost cents and a heavy day can cost dollars.
- **Sharing and previews:** a link that many people open is egress and thumbnails; R2 has no egress charge, so this is small, but set a limit on public links per account.
- **Storage:** 10 GB costs 15¢. Versions of the same model count; a limit on versions kept long, not on current files.

## What would change the answer

1. **Churn above 7 % a month, or conversion under 4 %:** the pessimistic case becomes the likely one. Learn these first, from the first 50 trial users.
2. **A custom Paddle fee** (say 4 % + 25¢ on small tickets): the monthly fee would fall to $0.45 (9 %), the same as Stripe, with no tax work.
3. **A measured job cost** far from the guess ($0.005 short, $0.04 route): rescale the compute allowance.
4. **Marketing spend:** every $10 of marketing per payer takes about two months of margin at the middle case; not modelled.
5. **Support cost per user:** at $0.33 a user it is the largest variable line; good docs and few bugs (and a calm product) lower it more than any hosting choice.
6. **A price change:** the margins at $7 or $10 are much higher (the fixed 50¢ is a smaller share). The price is not locked (`in_1817`).

## To do before relying on this

- Paddle's own quote and payout timing; Stripe Billing's current fee; whether a Stripe tax filing partner exists and its price.
- A real list of where tax registration would be needed at what sales (thresholds), asked of an accountant (`q_legal_review_before_launch`).
- Measure real trial starts, conversion and churn on a small group before any price promise.
