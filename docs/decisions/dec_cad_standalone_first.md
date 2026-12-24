---
id: dec_cad_standalone_first
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_1853
date: 2026-12-03
depends_on:
  - dec_platform_generic: that entry is what is built later; this one says it is not needed for the modeler to be ready
  - dec_mvp_no_routes: the first release has no routes, so the modeler needs no server for its own work
  - dec_server_is_home: the beta departs from it (the file on the person's disk is the home until accounts exist)
  - prin_work_never_hostage: a local file and a working export are the cleanest form of it
alternative_to:
---
# The modeler is made production-ready alone; accounts, subscriptions and server storage come later

**Proposed, not approved.** The human said to decide what the modeler alone needs, and to build the generic business environment and the subscription and storage later (`in_1853`). The proposed shape: the modeler ships as a static web app that saves to a file, with browser storage only as a safety copy, as a closed beta of 20 to 50 people; five small seams (document store, "is this allowed?", a metering hook, an account slot, heavy work behind the host interface) are put in now so the platform is added without changing the editor. The list of what the modeler needs is `docs/rebuild/production_readiness.md`.

## Rationale

The beta's numbers (conversion, churn, cost) cannot come from a design, only from users, so the shortest road to them is the modeler alone. The seams are small and expensive to retrofit. The cost is that for the beta the server is not the home of the work, so the app must say so and must not hide how to save.
