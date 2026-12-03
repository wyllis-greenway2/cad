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

## The two-stage trial (`in_1832`; the human's idea, not decided; `docs/business/growth_model_twostage.py`)

14 days with no card, then 15 more days free for adding a card, first charge at day 30 (a reminder first, one-click cancel; if the person lapses, the work stays read-only with export as before). **Assumed, not measured:** conversion a little above the no-card case (5 / 9 / 14 % against 4 / 7 / 12 %, because people who add a card are engaged and the second stage catches those who needed more time); a month's delay before the first payment; an extra $0.10 of trial cost per start. The same growth and churn as above, Paddle, 40 % yearly, base capped. Profit per month and users:

| | Month 3 | 6 | 12 | 24 | 36 | Cumulative, 36 months |
|---|---|---|---|---|---|---|
| Pessimistic, no card | 11 users, −$64 | 20, −$31 | 33, $16 | 47, $67 | 53, $88 | $1.2k |
| Pessimistic, two-stage | 10, −$80 | 22, −$36 | 39, $28 | 58, $96 | 66, $125 | $1.8k |
| Middle, no card | 42, $30 | 85, $181 | 176, $500 | 411, $1,315 | 637, $2,136 | $35k |
| Middle, two-stage | 36, −$14 | 90, $176 | 205, $574 | 498, $1,570 | 801, $2,669 | $42k |
| Optimistic, no card | 189, $513 | 411, $1,299 | 995, $3,363 | 3,196, $11,123 | 6,100, $21,677 | $309k |
| Optimistic, two-stage | 144, $287 | 389, $1,143 | 1,029, $3,369 | 3,421, $11,647 | 6,880, $24,201 | $329k |

**Reading it:** the two-stage trial is a few months slower to the first dollar (the delay) and then ahead by 10 to 20 % in payers and profit, *if* its assumed conversion gain is real. That gain is the guess everything rests on: if the two-stage conversion were no better than no card, the delay would make it slightly worse early and equal later. Nothing here shows it is worse; it also carries more care to do right (a reminder before the charge, an easy cancel, refunds with no argument), which are the parts that keep it inside `prin_carrot_no_stick`. The founder's pay, marketing, legal and income tax are not in these profits.

## A check of the user numbers against the market (`in_1833`)

**Where the first numbers came from:** assumptions, not data (said in this file's opening). The human found them low and asked for a proxy. **Searches found few hard figures; each is a company claim or a headline, none opened in full** (`docs/sources/README.md`): Autodesk says about 4.6 million Fusion "professionals and users" and 5 million education users (the personal-use count is not given); Onshape said "over 2 million users" (about 2021 to 2022); entry-level 3D printers shipped over a million units in a single quarter of 2025 (CONTEXT, Bambu Lab 37 % and Creality 39 % share); a snippet says Bambu Lab has 10 million monthly users; **FreeCAD, Shapr3D, Printables, MakerWorld and Thingiverse gave no user count.** So the market is in the millions: that part of the doubt is right.

**Why a big market does not mean big numbers here.** What counts is the share we reach and the share that pay. A rough top-down (every input an assumption of the AI's):

| Reach in 3 years (share of an assumed 2 million people who design their own parts) | Trial starts in total | Payers at month 36 (7 % convert, about 40 % still there) |
|---|---|---|
| 0.1 % | 2,000 | about 55 |
| 0.5 % | 10,000 | about 280 |
| **1 %** | 20,000 | **about 560** (the middle case above has 640) |
| 3 % | 60,000 | about 1,700 |
| 6 % with 12 % conversion and low churn | 120,000 | about 6,000 (the optimistic case) |

**Reading it:** the pessimistic case is about 0.1 % reach, the middle case about 1 %, the optimistic case 5 to 6 %, of a pool the AI picked. The pool could be 5 to 10 times bigger (every printer owner who ever edits a part; the free Tinkercad has tens of millions of accounts, general knowledge, not checked), which moves every row up the same way; and "registered" or "monthly" users are not people who would pay: free-tool users are the price-sensitive crowd this product aims at, and free-to-paid rates are in the low single digits. **For comparison, 100,000 payers would be 5 % of the pool paying, a result of Fusion's scale.** So the AI's view: **the numbers are not too low in kind, but the range is too narrow at the top.** A fair spread for month 36: 50 to 300 payers if little is done to be found; 500 to 2,000 for a steady channel (a video series, a forum, the file-rescue pitch landing in the print community); 5,000 to 20,000 only on a breakout or a funded marketing effort. The product-market-fit and the way people find it decide which; the model cannot.

**What a better anchor would be:** the number of people who search for or ask the questions the product answers (STL to solid, unit problems, "free CAD that is not a trap"), the subscriber counts of the biggest CAD and printing channels, and the sales of the one-person CAD products (Plasticity, Shapr3D's early years); none was found. Learn from the first 50 trial users, then re-run `growth_model.py` with real numbers.

## Yearly cash flow for the three ranges (`in_1834`; `docs/business/cashflow_by_year.py`)

The widened range turned into dollars: three cases tuned to about 100, 1,000 and 10,000 payers at month 36. **Cash basis** (a yearly plan pays $49 up front and again at renewal), 5 % monthly churn, 7 % conversion, 40 % of new payers yearly, Paddle, base capped, a **$10,000 start-up cost** (lawyer, patent attorney, accountant, set-up: a guess, `q_legal_review_before_launch`). Costs are fees, variable cost, trial cost and fixed cost.

| | Little marketing (about 100) | Steady channel (about 1,000) | Breakout (about 10,000) |
|---|---|---|---|
| Year 1: payers at end, cash in, net | 68, $3.2k, **$1.4k** | 281, $12.2k, **$8.4k** | 1,516, $62.6k, **$47.6k** |
| Year 2 | 89, $5.9k, **$3.5k** | 657, $35.6k, **$26.8k** | 5,248, $255.9k, **$199.0k** |
| Year 3 | 101, $7.3k, **$4.7k** | 1,014, $65.0k, **$50.0k** | 9,730, $590.6k, **$461.3k** |
| Net as a share of cash in (years 1, 2, 3) | 43, 60, 65 % | 69, 75, 77 % | 76, 78, 78 % |
| Cumulative after the start-up cost, end of year 1, 2, 3 | −$8.6k, −$5.1k, **−$0.4k** | −$1.6k, +$25k, +$75k | +$38k, +$237k, +$698k |
| Monthly net near the end of year 3 (about) | $400 | $4,200 | $38,000 |

**Reading it, with the care it needs:**
- **Little marketing:** the product pays for its own running costs from the first year and **takes three years to repay a $10k start-up cost**. About $4k a year is not an income: a side project that stays alive. The risk is spending a year on it and learning that without a way of being found it does not move.
- **Steady channel:** a part-time income by year 2 (about $2k a month net) and a full one only late in year 3 (about $4k a month, before tax and before any pay for help). The start-up cost is repaid in year 2.
- **Breakout:** a company. Cash is high enough to hire. **The model is least reliable here**: 10,000 users bring support volume (the model has $0.33 a user a month), infrastructure beyond one database, and a person or two; the fixed-cost line ($90 plus $60 per 500 users) is too low at that scale, so read its margin as an upper bound.
- **Taxes and pay are not in any of it.** In the US a self-employed person pays roughly a quarter to a third of profit in income and self-employment tax (general knowledge, not checked), so about $3,000 a year of the steady case's $26,800 in year 2 is not the owner's before that.
- **Yearly plans move cash forward**: in year 1 the steady case receives about 40 % of its cash from yearly payments up front. Payout timing from Paddle (reported monthly with a delay, unverified) pushes some of that later.
- **Marketing is not in the model.** Reaching 1,000 payers from a standing start may take paid or time-costly work; a $5,000 spend that brings a hundred payers a year is paid back in about a year at $5 a month, but nothing here says whether it would.
- **The pattern** is the useful result: the margin is high (60 to 78 %) in every case because the costs are small, so **the whole question is how many people find it**. The early months and the first year are decided by that and not by any cost or fee choice.
