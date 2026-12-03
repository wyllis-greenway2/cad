# Decision worksheet: quality, then protection, then cost

The method of `prin_tradeoff_order` (`in_1817`, `in_1819`, `in_1820`; defaults approved; `in_1825` and `in_1827`: a rough guideline with named exceptions). **Use it for a contested decision** (where a piece of work runs, base or module, what to cache, which route first). Skip it when the answer is obvious. Fill it in, then put the result and the reasons in the decision entry it belongs to.

## The bands (lower is better, for all three)

Give each option one band per criterion: 0 to 4. Say why in a line, and say what the band rests on (measured, estimated, a guess).

| Band | **Quality**: how bad this is for the person | **Protection**: what a copier gains from what this leaves on their machine | **Cost**: per active user per month, as a share of the plan price |
|---|---|---|---|
| 0 | Not noticed | Nothing: public or standard math, a commodity | under 1 % |
| 1 | A careful user notices now and then | Small: days to write again | 1 to 5 % |
| 2 | Noticed in everyday work | Moderate: weeks to write again | 5 to 20 % |
| 3 | Changes what they can do or how the product feels (a missed frame budget, a long wait, a failure on big models) | Substantial: months; a core difference from other tools | 20 to 50 % |
| 4 | Breaks a promise or cannot be used | Crown jewel: the data or the method that is the moat | over 50 % |

Quality should rest on measured things where there are any: frame time against the budget, how long a rebuild takes, the size where it fails, whether work can be lost. Cost is a share of the plan price, so it stays right when the price changes (`q_cost_per_user` is the figure it waits for).

## The steps

1. **Constraints.** List the principles and invariants that touch the decision. An option that breaks one is out. (Examples: no degraded output; no silent change to a file; a file opens with no module; the kernel only through its interface.)
2. **Floor.** An option at quality band 3 or 4 is dropped if another option is at band 2 or better.
3. **Bands.** Score what is left, with reasons.
4. **Compare.** Make the best-quality option the champion (ties: the lower protection band, then the lower cost band). For each challenger, in order of quality:
   - same quality band: the lower protection band wins (equal protection: the lower cost band);
   - one band worse on quality: it wins only if its protection band is **two or more lower** than the champion's;
   - two or more bands worse on quality: it does not win;
   - then the same between protection and cost: one band worse on protection wins only if its cost band is two or more lower.
   A winning challenger becomes the champion. The most that is ever given up is one band, for a gain of two.
5. **Close call?** If the result changes when the options are compared in another order, or an estimate could flip it, the human decides, and the entry says so.

## Exceptions (a guideline, not a ruler)

After step 5 the human may override the result for one of these reasons. Write which one, the reason, and what would reopen it; the human approves (the AI may propose).

1. **A trust moment** (a failure, a lost save, an export, a lapse): the most reliable placement. *Example: reference repair after a failed rebuild stays in the browser first, though the bands say server.*
2. **One mechanism over two:** the generic design, not a second path for one feature.
3. **Upkeep and legal burden:** avoid a custom build or a licence duty, whatever the bands say. Upkeep is not scored. *Example: IGES on a server, to drop the rebuilt kernel.*
4. **Irreversibility:** shipped code cannot be taken back. Unsure about a high-protection piece: keep it on the server. Unsure about a latency-bound piece: start in the browser.
5. **Learn first:** the simplest option, then measure, with a date or event to look again. *Example: a manual "send to server" before an automatic size threshold.*
6. **Not yet:** keep what exists until the better path is built. *Example: IGES keeps the rebuilt kernel until the server path exists.*
7. **Fairness of cost:** the cost lands on the person who causes it (an allowance), even if absorbing it would be cheaper.

If most of a table's rows are exceptions, change the method, not the rows.

## The form

```
Decision:            (one line)
Options:             A, B, ...
Constraints touched: (and which option each removes)
Floor:               (which option, if any, is dropped)

Option | Quality band + reason + evidence | Protection band + the named thing a copier gets | Cost band + reason
A      |                                  |                                                |
B      |                                  |                                                |

Result:              (the champion, and the step that decided it)
Confidence:          (measured / estimated / guess; what is missing)
Undoable?:           (how a wrong choice is reversed)
Look again when:     (what change would reopen it: a cost, a measurement, the price, usage)
Exception:           (none, or which of the seven, the reason, and what reopens it; approved by the human)
Decided by:          (the rule, the exception, or the human if it was a close call)
```

## Worked examples (to see that the rule behaves; the numbers are the AI's estimates, not measured)

| Decision | Local | Server | Result |
|---|---|---|---|
| Exact rebuild after an edit, a small model | Q 0, P 0, C 0 | Q 2 (a round trip on every edit is felt), P 0, C 1 | Same-or-better quality locally by two bands: **local** |
| The same, a very large model | Q 3 (a long wait, may run out of memory), P 0, C 0 | Q 1, P 0, C 2 | Local is dropped by the floor: **server**, by escalation |
| A gear maker's live preview | Q 0, P 0 (standard published formulas), C 0 | Q 1 (a delay while dragging), P 0, C 2 | One band worse for no protection gain: **local** |
| Mesh restore | Q 1, P 3 (the method shipped to everyone), C 0 | Q 1, P 0, C 2 | Equal quality, protection decides: **server** |
| The sketch solver | Q 0, P 1, C 0 | Q 3 (every drag waits on the network), P 0, C 2 | Dropped by the floor: **local** |
| Rebuildable caches (tessellations) | Q 0, P 0, C 0 | Q 0, P 0, C 2 | Equal on both: cost decides: **local** |
| A free-tier export made coarse so that people upgrade | (not a placement) | | Out at step 1: `prin_work_never_hostage` rule 3 |

## Guardrails

- **Name the thing.** A protection band needs a specific asset a copier would get ("the recognition method", "the shrink tables"), not "it could be copied".
- **Score what this placement alone keeps off the machine.** If the same code has to ship to the browser anyway (for previews, picking or the interface), moving one job to the server does not protect it: its protection band is the same on both sides. Found when the placement table was run (`dec_work_placement`).
- **Say how sure you are.** A guess is marked a guess; prefer a choice that can be undone (the kernel's interface lets work move between the browser and a server).
- **Keep the numbers in one place.** The cap (one band) and the exchange (two for one) are set here and in `prin_tradeoff_order`; change them in both, in the open, with the human.
- **Look again.** Costs, usage, measurements and the price change; each decision says what would reopen it.
