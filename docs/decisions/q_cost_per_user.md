---
id: q_cost_per_user
kind: question
status: open
origin: ai-unreviewed
human_input: in_1809, in_1829, in_1830
date: 2026-12-03
depends_on:
alternative_to:
---
# What does one base user cost the company per month?

**A first estimate is in `docs/business/cost_model.md`** (`in_1829`; prices from searches, usage guessed, so the question stays open). Findings: the payment fee is the biggest line for a light or typical user (15 % of a $5 monthly sale on Paddle, 6 % on a yearly plan, 9 % on Stripe monthly); storage and bandwidth are negligible; a heavy user of server jobs is the blowout risk (about $3.4 on the $5 plan) and needs an allowance in the base; fixed costs are about $75 to $105 a month (about 16 to 22 payers); AI cost is unknown. **A growth, caps and cash-flow model followed** (`docs/business/growth_and_cashflow.md`, `in_1830`): with a 10 GB storage and $0.50 compute allowance no base user costs more than 41 % of $5; Stripe saves only about $0.25 a monthly payer and pays for its tax work above about 400 to 900 payers, so Paddle first is the numbers' view (a recommendation, not decided). It is the number to find before the price is announced (`dec_base_plan_and_trial`: $5 base). Pieces to estimate: hosting and bandwidth (the kernel is about 25 MB, 7 MB compressed, per cold load, less with caching and a CDN: `docs/decisions/dec_startup_speed.md`), sign-in, the cloud storage allowance, the payment provider's cut, support time, and the cost of one server job for a route (`dec_routes_server_side`). The result decides the size of the base cloud allowance, whether route jobs fit in a modest allowance or need a priced module, and whether $5 leaves enough to live on.
