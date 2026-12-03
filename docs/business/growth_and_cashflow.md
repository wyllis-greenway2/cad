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

## Monthly cash flow (`in_1835`; `python3 docs/business/cashflow_by_year.py monthly`)

Same assumptions as the yearly table: cash basis (a yearly plan's $49 arrives at signup and each renewal, so the cash in has a bump in the months its cohorts renew), a $10,000 start-up cost at month 0, Paddle, base capped. "Payers" are monthly plus yearly subscribers active. Dollars, rounded.

### Little marketing (about 100 payers at month 36)

| Month | Payers | Cash in | Costs | Net | Cumulative (after start-up) |
|---|---|---|---|---|---|
| 1 | 7 | 166 | 121 | 45 | -9,955 |
| 2 | 14 | 187 | 127 | 60 | -9,895 |
| 3 | 21 | 207 | 133 | 74 | -9,821 |
| 4 | 27 | 226 | 139 | 87 | -9,734 |
| 5 | 33 | 244 | 144 | 100 | -9,634 |
| 6 | 39 | 261 | 149 | 112 | -9,522 |
| 7 | 44 | 277 | 154 | 123 | -9,399 |
| 8 | 49 | 292 | 158 | 134 | -9,265 |
| 9 | 54 | 307 | 163 | 144 | -9,120 |
| 10 | 59 | 321 | 167 | 154 | -8,966 |
| 11 | 63 | 334 | 171 | 163 | -8,803 |
| 12 | 68 | 347 | 174 | 172 | -8,631 |
| 13 | 70 | 437 | 182 | 255 | -8,376 |
| 14 | 72 | 448 | 185 | 263 | -8,113 |
| 15 | 74 | 459 | 187 | 271 | -7,842 |
| 16 | 76 | 469 | 190 | 279 | -7,562 |
| 17 | 78 | 479 | 192 | 287 | -7,276 |
| 18 | 80 | 488 | 194 | 294 | -6,982 |
| 19 | 82 | 496 | 196 | 300 | -6,682 |
| 20 | 84 | 505 | 198 | 307 | -6,376 |
| 21 | 85 | 513 | 200 | 313 | -6,063 |
| 22 | 87 | 520 | 202 | 318 | -5,745 |
| 23 | 88 | 527 | 204 | 324 | -5,421 |
| 24 | 89 | 534 | 205 | 329 | -5,092 |
| 25 | 91 | 583 | 209 | 373 | -4,719 |
| 26 | 92 | 589 | 211 | 378 | -4,341 |
| 27 | 93 | 595 | 212 | 382 | -3,958 |
| 28 | 94 | 600 | 213 | 387 | -3,572 |
| 29 | 95 | 605 | 215 | 391 | -3,181 |
| 30 | 96 | 610 | 216 | 394 | -2,787 |
| 31 | 97 | 615 | 217 | 398 | -2,388 |
| 32 | 98 | 620 | 218 | 401 | -1,987 |
| 33 | 99 | 624 | 219 | 405 | -1,582 |
| 34 | 100 | 628 | 220 | 408 | -1,174 |
| 35 | 101 | 632 | 221 | 411 | -764 |
| 36 | 101 | 635 | 222 | 414 | -350 |

### Steady channel (about 1,000)

| Month | Payers | Cash in | Costs | Net | Cumulative (after start-up) |
|---|---|---|---|---|---|
| 1 | 21 | 475 | 178 | 296 | -9,704 |
| 2 | 42 | 563 | 201 | 361 | -9,342 |
| 3 | 64 | 654 | 225 | 429 | -8,914 |
| 4 | 86 | 747 | 249 | 498 | -8,416 |
| 5 | 108 | 843 | 274 | 569 | -7,847 |
| 6 | 130 | 942 | 299 | 643 | -7,204 |
| 7 | 154 | 1,045 | 326 | 719 | -6,485 |
| 8 | 178 | 1,152 | 353 | 799 | -5,686 |
| 9 | 202 | 1,263 | 381 | 882 | -4,804 |
| 10 | 228 | 1,378 | 410 | 968 | -3,836 |
| 11 | 254 | 1,499 | 441 | 1,058 | -2,778 |
| 12 | 281 | 1,624 | 472 | 1,152 | -1,626 |
| 13 | 305 | 1,978 | 517 | 1,462 | -165 |
| 14 | 329 | 2,129 | 550 | 1,579 | 1,414 |
| 15 | 355 | 2,288 | 585 | 1,703 | 3,117 |
| 16 | 382 | 2,454 | 622 | 1,833 | 4,950 |
| 17 | 411 | 2,629 | 660 | 1,969 | 6,919 |
| 18 | 441 | 2,813 | 700 | 2,113 | 9,032 |
| 19 | 472 | 3,007 | 743 | 2,264 | 11,296 |
| 20 | 505 | 3,211 | 788 | 2,423 | 13,719 |
| 21 | 540 | 3,427 | 835 | 2,591 | 16,311 |
| 22 | 577 | 3,654 | 885 | 2,769 | 19,079 |
| 23 | 616 | 3,893 | 937 | 2,956 | 22,035 |
| 24 | 657 | 4,146 | 993 | 3,153 | 25,188 |
| 25 | 700 | 4,533 | 1,059 | 3,475 | 28,663 |
| 26 | 740 | 4,708 | 1,099 | 3,608 | 32,271 |
| 27 | 778 | 4,877 | 1,138 | 3,739 | 36,010 |
| 28 | 813 | 5,042 | 1,175 | 3,867 | 39,876 |
| 29 | 846 | 5,202 | 1,210 | 3,992 | 43,869 |
| 30 | 876 | 5,359 | 1,243 | 4,116 | 47,985 |
| 31 | 905 | 5,513 | 1,274 | 4,239 | 52,224 |
| 32 | 931 | 5,665 | 1,304 | 4,361 | 56,585 |
| 33 | 955 | 5,814 | 1,332 | 4,481 | 61,066 |
| 34 | 976 | 5,961 | 1,359 | 4,602 | 65,668 |
| 35 | 996 | 6,107 | 1,385 | 4,722 | 70,391 |
| 36 | 1,014 | 6,252 | 1,409 | 4,843 | 75,234 |

### Breakout (about 10,000)

| Month | Payers | Cash in | Costs | Net | Cumulative (after start-up) |
|---|---|---|---|---|---|
| 1 | 88 | 1,978 | 459 | 1,519 | -8,481 |
| 2 | 179 | 2,425 | 569 | 1,855 | -6,626 |
| 3 | 276 | 2,904 | 687 | 2,217 | -4,409 |
| 4 | 379 | 3,419 | 814 | 2,606 | -1,804 |
| 5 | 488 | 3,975 | 950 | 3,026 | 1,222 |
| 6 | 605 | 4,576 | 1,096 | 3,480 | 4,702 |
| 7 | 729 | 5,226 | 1,254 | 3,973 | 8,675 |
| 8 | 863 | 5,932 | 1,424 | 4,508 | 13,183 |
| 9 | 1,008 | 6,700 | 1,609 | 5,091 | 18,274 |
| 10 | 1,164 | 7,535 | 1,810 | 5,725 | 23,999 |
| 11 | 1,333 | 8,446 | 2,029 | 6,417 | 30,416 |
| 12 | 1,516 | 9,440 | 2,267 | 7,173 | 37,589 |
| 13 | 1,695 | 11,452 | 2,574 | 8,878 | 46,467 |
| 14 | 1,892 | 12,732 | 2,855 | 9,878 | 56,345 |
| 15 | 2,107 | 14,133 | 3,161 | 10,972 | 67,317 |
| 16 | 2,342 | 15,668 | 3,497 | 12,171 | 79,488 |
| 17 | 2,599 | 17,351 | 3,866 | 13,485 | 92,973 |
| 18 | 2,881 | 19,196 | 4,269 | 14,926 | 107,899 |
| 19 | 3,190 | 21,219 | 4,712 | 16,507 | 124,406 |
| 20 | 3,529 | 23,440 | 5,198 | 18,243 | 142,649 |
| 21 | 3,900 | 25,879 | 5,731 | 20,148 | 162,797 |
| 22 | 4,308 | 28,556 | 6,316 | 22,239 | 185,036 |
| 23 | 4,756 | 31,496 | 6,959 | 24,537 | 209,573 |
| 24 | 5,248 | 34,727 | 7,665 | 27,061 | 236,635 |
| 25 | 5,788 | 38,777 | 8,471 | 30,306 | 266,940 |
| 26 | 6,295 | 40,780 | 8,964 | 31,816 | 298,756 |
| 27 | 6,770 | 42,733 | 9,432 | 33,302 | 332,057 |
| 28 | 7,215 | 44,645 | 9,877 | 34,769 | 366,826 |
| 29 | 7,629 | 46,524 | 10,299 | 36,225 | 403,051 |
| 30 | 8,014 | 48,377 | 10,701 | 37,675 | 440,726 |
| 31 | 8,370 | 50,212 | 11,084 | 39,128 | 479,854 |
| 32 | 8,697 | 52,037 | 11,447 | 40,590 | 520,444 |
| 33 | 8,997 | 53,862 | 11,793 | 42,069 | 562,513 |
| 34 | 9,269 | 55,695 | 12,122 | 43,574 | 606,087 |
| 35 | 9,514 | 57,546 | 12,434 | 45,112 | 651,199 |
| 36 | 9,730 | 59,426 | 12,732 | 46,694 | 697,893 |
**What to read in the monthly tables.** The first payer in month 1 is generous: the model lets a trial that starts in a month pay in the same month, where a real trial takes 14 days (30 in the two-stage version) and Paddle pays out later (reported monthly, unverified): **shift every column about one month right.** Cash in is lumpy in the real thing; the model smooths it by cohort. In the little-marketing case the business nets $45 in month 1 and $172 in month 12; in the steady case $296 and $1,152, with the start-up cost repaid in month 14 to 15; in the breakout case $1,519 and $7,173, repaid in month 5 to 6. **The first quarter is nearly the same size in every case at the bottom (a few hundred dollars a month at most except the breakout)**, which is why a first year of real numbers is the test of which case is the real one.

## Referral and affiliate effect (`in_1838`; `docs/business/growth_referral_model.py`; ideas in `dec_growth_levers`)

Accrual basis, so the baseline differs a little from the cash tables (1,169 payers at month 36 in the steady case, not 1,014). Referrals are new payers brought by existing payers, `k` per payer-year (a guess; a solitary desk tool may be below 0.3). A credit is a free month for the new payer; an affiliate is a 25 % recurring commission on referred payers.

| Steady channel | Payers at month 36 | Cumulative cash at month 36 |
|---|---|---|
| No referrals | 1,169 | $53.5k |
| Credit, k = 0.15 | 1,331 | $59.4k |
| Credit, k = 0.3 | 1,530 | $66.4k |
| Affiliate 25 %, k = 0.3 | 1,530 | $62.9k |
| Credit and affiliate, k = 0.5 | 1,873 | $66.0k |
| *Little marketing, none* | *124* | *−$3.1k* |
| *Little marketing, credit, k = 0.3 / 0.5* | *176 / 229* | *−$0.7k / +$1.5k* |

A referral rate of 0.3 offsets about half of a 5 % monthly churn: **a gain of about 30 to 60 % in payers, not ten times**. The credit costs less cash than the affiliate for the same payers; the affiliate's value is in reaching audiences the model does not count. Finding the product, and churn, remain the levers.

## Market anchors found (`in_1840`; searched, snippets and aggregators only, none opened in full; `docs/sources/README.md`)

| Anchor | What was found | Use |
|---|---|---|
| **Shapr3D** (the nearest funded rival that sells subscriptions to makers and designers) | "20k PRO users" (a company blog post, undated); 2023 revenue about $10.55M (CB Insights; one aggregator); funding $21.8M to $28.3M depending on the source | The scale a funded team reached after years: **about 20,000 payers at about $300 a year**. 10,000 payers at $5 a month ($60 a year) is about $600k a year, half their payer count at a fifth of the price |
| **Plasticity** (one developer, sold once) | Indie $175 and Studio $299 perpetual, a year of updates; **no sales figure found** | No count; shows a solo tool can charge and live. Perpetual pricing is a different model |
| **CAD tutorial channels** | Product Design Online about 326K subscribers (VidIQ, Aug 2025); NYC CNC about 400K (an older Autodesk post); Tyler Beck about 24K; no count for Maker's Muse or CNC Kitchen | A single maker channel reaches hundreds of thousands. A guess at the funnel (not from data): a video reaches a few percent of subscribers, 1 to 2 % of those click, so 300K subscribers might send a few hundred to a few thousand trial starts per video, and about 7 % of those pay |
| **Searches for the problem** ("STL to STEP", "fix STL units") | **No volume found**; many converter pages exist (anyconv, convert.guru claims 2,000+ conversions a day) | A rival free converter's own claim is the only figure: the question is real and served by free converters. Needs a keyword tool (Google Keyword Planner, Ahrefs, Semrush) |
| **Onshape free plan** | Free data is public; no count of free users or hobbyist share | None |

**What this does to the ranges:** the one hard anchor, Shapr3D, says a well-funded team with a known product got to about 20,000 payers at a much higher price; **10,000 payers at $5 would be a big result for a solo builder, and the breakout case should be read as the top of what a small team might do, not a likely year-3 figure.** The steady case (about 1,000 payers, $65k a year) is about a twentieth of Shapr3D's payer count and looks reachable with a good channel (a few creator reviews, a share-by-link loop). The little-marketing case remains the likely floor. No source contradicts the ranges, and none confirms them either; the first 50 trial users still decide. Still missing: keyword-tool numbers and a sales figure for any one-person CAD tool.
