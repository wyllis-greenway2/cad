---
id: q_legal_review_before_launch
kind: question
status: open
origin: ai-unreviewed
human_input: in_1795, in_1809
date: 2026-12-03
depends_on:
alternative_to:
---
# The legal review before any charge or public launch

The human wants "licenses to be good" (`in_1795`); this is the list for a lawyer (the AI gives no legal advice; `docs/licenses.md` already asks for a review before a paid release):
1. **Licences:** OpenCASCADE (LGPL-2.1: a separate replaceable `.wasm`, the build recipe published, a Licenses screen) in the browser and on a server; the replicad MIT package; every runtime dependency; the custom kernel build with IGES (`tools/kernel-build/`); no GPL or AGPL.
2. **Patents:** talk to a patent attorney before any public launch or demonstration, since disclosure can end patentability (US grace year, little elsewhere); the interaction model (orb, marks, offers) and the mesh restore method may be candidates.
3. **Terms and privacy:** plain-language terms; the usage statistics (`dec_feedback_and_friction`: on by default, anonymous unless sent with a help request, 90 days, a switch in Settings); the grandfathering policy wording per region (`dec_grandfathering_goodwill`); trial and refund rules; the abuse ladder (`q_enforcement_last_resort`); the no-AI-training promise.
4. **Reading competitors' files:** reverse engineering for interoperability is allowed in some places (the EU software directive, US case law) but end-user licences and anti-circumvention laws complicate it; the AI advises against reading native formats for now.
5. **Supplier models:** McMaster-Carr's licence is reported to forbid 3D printing or fabrication from its models: check before any parts library (`dec_parts_*`).
6. **Liability** for route output (G-code) and insurance.
7. **Trademark** of the name; merchant of record agreement; sales tax.
