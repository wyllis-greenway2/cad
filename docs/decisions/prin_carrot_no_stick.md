---
id: prin_carrot_no_stick
kind: principle
status: accepted
origin: human
human_input: in_1799, in_1800
date: 2026-12-03
depends_on:
alternative_to:
---
# The carrot, never the stick: how the company treats customers

Stated by the human (`in_1799`, `in_1800`). The company runs on value, not on pressure:

1. **Eager on both sides.** A customer should pay because they get more than they expected and feel cared for, not because leaving is made costly. No feature exists mainly to push people into paying.
2. **No hooks, no traps.** For example: a downgrade that makes a person's files public, or loses them access to their work, is never done. Nothing is bought that must be bought to use the product (no forced support packages).
3. **Honest and trustworthy.** Prices, limits and terms are published plainly and exactly; a limit is never a vague word ("limited").
4. **Limits protect us from real costs, not from hobbyists.** A limit exists only where use costs the company real money (servers, storage), or to separate a niche domain into a module (`dec_modules_model`). Hobbyist and production features are never mixed on purpose to force an upgrade.
5. **No surprise bills.** A limit stops the work and says so; it offers an optional top-up and never bills extra on its own.
6. **If they treat us well, we treat them well, and the reverse.** Abusive customers are guarded against by structure (quotas, rate limits, a merchant of record, signed entitlements: `dec_protection_stack`), not by punishing everyone. Enforcement is quiet and proportionate, and begins with a question, not a lockout. A person we part ways with is refunded and given time to export (what the last resort is: `q_enforcement_last_resort`).
7. **Free trial, no free tier** (`dec_base_plan_and_trial`).

## Rationale

The human's own experience of other CAD programs (`in_1796`: "I would gladly spend $25 per month for my tool" for a good interface; the research in `docs/business/market_research.md`) is that the damage comes from the traps: degraded free exports, public-by-default files, quotas that punish productive users, terms that change under people. Trust is what the company is selling alongside the interface, so the rules that protect trust are written down as a principle and not left to each decision.
