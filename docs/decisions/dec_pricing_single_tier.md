---
id: dec_pricing_single_tier
kind: decision
status: accepted
origin: human
human_input: in_001, in_1800, in_1809
date: 2026-11-04
---
# One tier, everything included

$5/month or $49/year, a single tier with no feature gating, and a 14-day full-featured trial. STL and
3MF export are never restricted. A team tier (about $25/month for 5 seats) is a possible later addition
with individual pricing staying at $5/month.

## Rationale
Human-authored: blueprint sections 4 and 20 (fair pricing as positioning; volume over extraction). Not
revisited since the blueprint. Things to weigh before launch: free competitors (Fusion personal use,
Onshape free), community dislike of subscriptions, and app-store fees on mobile.

**Refined (2026-12-03, `in_1800`, `in_1809`):** the $5 and $49 and the 14-day trial stand, and the **base plan has no feature gating**. Later upgrades are **modules** a person adds, not plans (`dec_modules_model`), and the base plan, the founders' price lock and the lapse state are in `dec_base_plan_and_trial`. No tier and no module price is defined yet. "No feature gating" now means: nothing in the base is held back to push an upgrade. The team tier above is not decided either way.
