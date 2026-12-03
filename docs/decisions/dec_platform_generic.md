---
id: dec_platform_generic
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_1851
date: 2026-12-03
depends_on:
  - dec_modules_model: the catalogue and the "is this allowed?" question are that entry's seams, made generic
  - dec_server_is_home: the document store is where the server's role as home is built
  - dec_protection_stack: the signed entitlement token is the one thing an app reads
  - dec_work_placement: the platform and app split sits above the browser and server split it fixes for CAD work
alternative_to:
---
# The business layer is a platform with five contracts, and CAD is its first app

**Proposed, not approved.** The human intends a "creative space" (writing, spreadsheet, modelling, image and video tools) under one subscription, with extras added on the same lines as modules (`in_1851`). To keep that open at little cost, the business layer is built as an app-neutral **platform** with five contracts: identity (account and members), a catalogue of plans, apps and modules as data, a signed entitlement token, an opaque typed document store, and meters and jobs. The platform never opens a document and never calls a kernel. Billing sits behind a thin internal interface with our own subscription state machine and the processor as an adapter. **Only CAD is built first; no plug-in framework, shared UI kit or launcher is built until a second app exists.** Detail: `docs/business/launch_plan.md`.

## Rationale

The contracts are mostly tables and one token, so they cost little now and are expensive to retrofit; an app-hosting framework designed for one app is usually wrong for the second. A processor change is probable, and the state machine is what the rest depends on, so only that is kept ours. The $5 was costed for CAD alone, so the suite's price is a separate open question (`q_suite_pricing_and_costs`).
