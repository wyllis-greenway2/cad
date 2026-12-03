---
id: dec_growth_levers
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_1838, in_1839
date: 2026-12-03
depends_on:
  - prin_carrot_no_stick: referral rewards are credits and offers, never penalties or tricks
  - dec_positioning_and_market: the file-rescue and share-by-link ideas follow from the position
alternative_to:
---
# How the product can be found: the AI's ranked ideas (provisional, not approved)

The human asked how to do far better than the first cash flows and whether an affiliate or referral program would help (`in_1838`), then asked for it to be written down (`in_1839`). **That approved writing it down, not adopting it: every item is the AI's recommendation, to be approved or dropped one at a time.** The numbers are in `docs/business/growth_and_cashflow.md` (model: `docs/business/growth_referral_model.py`); all are assumptions.

**The finding:** the margin is 60 to 78 % in every case, so the number of people who find the product, and how many stay, decides everything. Referrals are worth having but are not a step change: each payer bringing 0.3 new payers a year works like cutting churn by half of a 5 % monthly rate, which adds about 30 to 60 % more payers at month 36 (steady case: 1,169 to 1,530; little-marketing case: 124 to 176), not ten times. The referral rate is a guess and may be optimistic for a tool used alone at a desk.

## The ideas, in the AI's order

1. **A shareable link that opens an editable model in a browser with no install.** The browser is the strongest advantage over desktop CAD: every share is an advertisement and a trial. Needs the share design (`dec_server_is_home`) and bears on `q_open_file_format` (a note was added there).
2. **The file-rescue wedge.** People who search for "STL to STEP", "fix STL units" or a way out of a competitor's file trap have the problem the import doctor and mesh restore solve (`dec_import_doctor`, `dec_mesh_restore`): a landing page and a guided import for them is the cheapest targeted traffic. A public demo without an account would clash with "no free tier" (`dec_base_plan_and_trial`); that is the human's call.
3. **A referral credit, built in from the start.** A free month for the new payer (the AI would also credit the referrer): cost about $0.32 of real cost plus $5 of forgone revenue, against cash for an affiliate; fits the carrot rule. No stick: never a penalty, never required.
4. **A creator affiliate program** (a recurring commission, about 25 %, for makers, YouTubers and Printables or MakerWorld designers who bring an audience), with an honest disclosure (an FTC requirement in the US). Reaches audiences the referral model does not count. Whether Paddle has built-in affiliate payouts is unchecked.
5. **Seeding the print community:** publish parametric models made with the app on Printables and MakerWorld with a link back; give a few makers and YouTubers a founders' account for honest reviews (no payment for praise).
6. **Cut churn.** One point a month off churn is worth more than most referral schemes. The ways are the product, calm support, the work never held hostage and the "keep going" offer at trial end.
7. **The price and the yearly plan.** A yearly plan cuts the fee from 15 to 6 %; a $7 to $8 price changes every margin line but not how many find the product. The price is not locked (`in_1817`).
8. **Education** (teachers and students bring classrooms): slower, a different channel; later.

## Not decided

The program's terms (the amounts, a cap, who is eligible, fraud and self-referral), whether a commission or a credit, the public demo, and the order. None of it is built. **Check before building:** the FTC rules on disclosure for affiliates, Paddle's payout rails for commissions, and the tax treatment of paying people (`q_legal_review_before_launch`).

## Rationale

The cash-flow models show that costs are small and the margin high, so growth is the lever; the ideas are ranked by how directly they reach people who are looking for what the product does. They stay provisional because the AI proposed them and the human approved only writing them down (rules 2 and 3).
