---
id: q_cost_per_user
kind: question
status: open
origin: ai-unreviewed
human_input: in_1799
date: 2026-12-03
depends_on:
alternative_to:
---
# What does one base user cost the company per month?

Not estimated yet, and it is the number to find before the price is announced (`dec_base_plan_and_trial`: $5 base). Pieces to estimate: hosting and bandwidth (the kernel is about 25 MB, 7 MB compressed, per cold load, less with caching and a CDN: `docs/decisions/dec_startup_speed.md`), sign-in, the cloud storage allowance, the payment provider's cut, support time, and the cost of one server job for a route (`dec_routes_server_side`). The result decides the size of the base cloud allowance, whether route jobs fit in a modest allowance or need a priced module, and whether $5 leaves enough to live on.
