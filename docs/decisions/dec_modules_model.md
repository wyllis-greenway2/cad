---
id: dec_modules_model
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1800, in_1801, in_1802, in_1809
date: 2026-12-03
depends_on:
  - dec_base_plan_and_trial: a module is what is added to the base plan; the base's promises limit what a module may be
  - prin_work_never_hostage: "a module gates making new things, never anything that exists" is one of its rules
  - inv_manufacturing_boundary: routes (and later makers) meet the app at one registry and a plain-data contract, which is what makes a module pluggable
alternative_to:
---
# Upgrades are modules, not plans (a concept; nothing is defined yet)

**Human's idea** (`in_1800`): upgrades are modules a person adds to the base, so they pay only for what they need and what costs the company extra is isolated (the routes, the gear maker and so on). **Human's rule** (`in_1801`, `in_1802`): *a module is access to build new things.* After a thing is made, editing and working with it does not need the module, because it is editable as part of an ordinary model (a gear already made keeps the gear edit tools; the person can also sketch their own to mesh with it). **No module and no price is defined for now** (`in_1801`); only the concept is kept and the base is designed to plug into it.

**What a module may be** (the test, approved in `in_1809`): it costs the company extra to run (server work), or it is a distinct domain that only some people need; and it is not part of the basic work of making and exporting a part. Hollow, sweep, loft, mirror and patterns are base (`in_1801`).

**Rules, approved in `in_1809`:**
1. A module controls the tools and services that **create** new things. It never controls opening, viewing, exporting or editing what is already in a file; a file always opens with no module (a test to write later).
2. The base only grows; a module never takes away what the base promises.
3. Each module is its own line item with its own price lock (`dec_grandfathering_goodwill`).
4. Modules may be **rented by the month**: a person building one gearbox adds the maker for a month and drops it; what was made stays.
5. A module with server cost includes an allowance; the limit stops the job and offers an optional top-up, never an extra bill.
6. One "your plan" page shows exactly what is paid; the app says when the modules add up to more than a bundle ("you would save by switching"). The list stays short and an "everything" bundle is fair.
7. **A file remembers which module made a part** (inert data), so on rejoining the tools recognise the old work (`in_1802`: "the gentle extra"). Not built yet.

**What the base keeps ready, with no module defined:** one place that answers "is this allowed?" by feature name (the app never branches on a plan name); tools and services register themselves (the manufacturing registry and the kernel boundary already work this way); the evaluators of step kinds stay in the base, so a gear record rebuilds with no module; a hook for metering server jobs, off by default; the signed entitlement token carries a list of module names (`dec_protection_stack`).

## Rationale

The human wants a cheap liberal base and fairness: pay only for what you need, and nothing that costs us extra is hidden in the base. Gating only the creation of new things makes a month's rental leave permanent results, which is a carrot, and costs the company nothing to allow since the editing code ships in the base anyway. A pirate who unlocks creation tools has the same engine as a customer, but no servers.
