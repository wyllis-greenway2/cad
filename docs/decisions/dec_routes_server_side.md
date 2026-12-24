---
id: dec_routes_server_side
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1796, in_1809
date: 2026-12-03
depends_on:
  - prin_manufacture_agnostic: a route is a separate module that takes a finished model; the model itself knows nothing of any route
  - inv_manufacturing_boundary: routes meet the app only at a contract of plain data, which is the seam that lets a route run on a server
  - dec_modules_model: routes are the first candidate for modules
alternative_to:
---
# Manufacturing routes are services behind the contract, server side by default

**Not in the first release (`dec_mvp_no_routes`, `in_1850`): the routes below are the long-term direction; none is built or promised for the minimum viable product.**

**The human's end state** (`in_1796`): the base model has manufacturing **routes** that prepare production files: a sand casting route (pattern with draft, shrinkage scaling, parting line, flask), CNC machining (material, toolpaths from a blank, G-code), plasma / laser / waterjet (kerf, nesting), and a print splitter that cuts a part to fit the bed with keys of the right tolerance (less valuable: many tools exist). Approved with the AI's reading (`in_1809`):

- A route is **plain data in, plain data out**: the client sends a model and settings (exact solid or recipe), the server returns plain data (a mesh with per-face values for a draft-angle colour map, polylines for a toolpath, a G-code file). The client is a **renderer** of results, so copying it copies none of the route's knowledge (curated shrink tables, tool and machine libraries, post-processors, validation).
- This matches `prin_manufacture_agnostic` (no route knowledge in the modeller) and `inv_manufacturing_boundary` (one contract, one registry) as they stand; **nothing in those entries changes**. The blueprint listed CAM as not yet done (`docs/origin/CAD_Blueprint.original.md` section 19): this is a widening of scope, decided by the human.
- Cheap, quick analyses (a draft-angle map) may run locally for speed, but that ships the algorithm; decided per route.
- Results are cached by a hash of the model and the settings. A server job has an allowance in its module and stops at the limit (`dec_modules_model`).
- Running OpenCASCADE on a server is not distributing it, which simplifies the LGPL position (`q_legal_review_before_launch`).
- **Risks kept in view:** the scope of CAM is very large, so one flagship route first (`q_first_customer_and_route`); G-code that damages a machine is a liability, so verification, disclaimers and probably insurance; real-world validation with shops.

Which route is first, and the module's price, are not decided.

## Rationale

The human's vision gives the product a reason to stay that no free tool offers, and the contract that already exists is the seam for running it on a server. The route knowledge, not the code, is the asset, and a server keeps it out of reach of a copy.
