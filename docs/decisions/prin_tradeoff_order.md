---
id: prin_tradeoff_order
kind: principle
status: accepted
origin: ai-proposed-human-approved
human_input: in_1817, in_1819, in_1820
date: 2026-12-03
depends_on:
  - prin_work_never_hostage: its rules are among the constraints that are never traded for protection or cost
alternative_to:
---
# Quality first, then protection, then cost, with a small tolerance

The human's order of priorities (`in_1817`): **the product must work really well regardless of cost or protection; protection second; cost last.** Where something is no better for quality or protection, put it where it costs least. The human then added a tolerance so the order is not absolute (`in_1819`): if a higher priority differs only a little, the next one decides; a small quality gain should not cost a large protection loss. Defaults approved (`in_1820`). The method, with the bands and a form, is in `docs/business/decision_worksheet.md`; use it when a decision is contested, and skip it for the obvious ones.

**The rule.**
1. **Constraints first, never traded.** The principles and invariants (for example `prin_work_never_hostage`, `prin_carrot_no_stick`, `inv_kernel_boundary`) filter the options. An option that breaks one is out, whatever it gains.
2. **A quality floor.** An option at quality band 3 or 4 is dropped if another option is at band 2 or better. If every option is that bad, the best goes on.
3. **Bands, lower is better.** Each option gets a band from 0 to 4 for quality (how bad it is for the person), protection (how much a copier gains from what it leaves on their machine) and cost (its share of the plan price, per active user per month), each with a one-line reason and its evidence.
4. **Compare in order, with a tolerance.** Against the best-quality option as the champion: a challenger with the **same** quality band wins on protection; a challenger **one band worse** on quality wins only if it is **two or more bands better** on protection; a challenger two or more bands worse on quality never wins. The same step from protection to cost: a challenger one band worse on protection wins only if it is two or more bands better on cost. **At most one band is ever given up, at an exchange of two for one.** A challenger that wins becomes the champion.

**Guardrails.** Name the specific thing a copier would get, not a general worry. Mark an estimate as an estimate and prefer a choice that can be undone. Say what would make us look again. The pairwise comparison can depend on the order options are compared in: when a result is close, the human decides.

## Rationale

The human wants a really good product and wants to be creative about moats, not to weaken the product for protection (`in_1817`), but also not to give up a large protection for a tiny gain in quality (`in_1819`). Written down once, the same method serves server against browser, base against module, what to cache, and which route comes first, and every decision can show its reasoning instead of repeating it.
