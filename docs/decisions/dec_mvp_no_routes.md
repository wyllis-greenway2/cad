---
id: dec_mvp_no_routes
kind: decision
status: accepted
origin: human
human_input: in_1850
date: 2026-12-03
depends_on:
  - dec_routes_server_side: routes stay the long-term direction; this entry only says none is in the first release
  - dec_base_plan_and_trial: the first release is the $5 base plan with the trial, which has no modules
alternative_to:
---
# The minimum viable product has no manufacturing routes

**The human decided** (`in_1850`): no manufacturing routes in the base release of the minimum viable product. The routes (casting, CNC and G-code, sheet cutting, the print splitter, design-for-manufacture checks) remain the long-term direction (`dec_routes_server_side`, `prin_manufacture_agnostic`) but none is built, priced or promised for the first release.

**What this means:**
- **No flagship route has to be chosen now.** The route half of `q_first_customer_and_route` is answered for the first release: none.
- **The first release's pitch rests on the interface, the import and file-rescue tools, and treating customers well** (`dec_positioning_and_market`), not on routes. The routes were the human's idea of the deeper, harder-to-copy advantage; for the first release that advantage is the interface and the trust, and the protection of the routes is not yet needed.
- **The seams stay.** The manufacturing boundary, the registry and the module hooks (`inv_manufacturing_boundary`, `dec_modules_model`) are kept so a route can plug in later; nothing is torn out and nothing new is built for routes.
- **Models of cost and growth** (`docs/business/`) already leave routes out of the base; the server-job allowance there is for large rebuilds, imports and the mesh restore.
- **Modules** are still undefined (`dec_modules_model`); with no route, the first release has no module to sell.

## Rationale

The human's call, made to keep the first release small and shippable. It removes the largest, riskiest scope item (CAM is very large and G-code carries liability, `dec_routes_server_side`) and lets the first customers judge the interface and the import tools, which are what the $5 plan is for. It costs the positioning its most distinctive long-term story until a route exists.
