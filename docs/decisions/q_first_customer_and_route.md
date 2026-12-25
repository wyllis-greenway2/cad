---
id: q_first_customer_and_route
kind: question
status: open
origin: ai-unreviewed
human_input: in_1796, in_1809, in_1850, in_3503
date: 2026-12-03
depends_on:
alternative_to:
---
# Who is the first customer, and which route comes first?

**Answered in part (`in_1850`).** **Route: none in the first release** (`dec_mvp_no_routes`); which route comes first later stays open. **Customer: the human believes a general hobbyist, but is not sure.** The question stays open for the customer; test it with the first trial users (the trial's real conversion and who converts will say more than a guess). What the research found about hobbyists is in `docs/business/market_research.md` and `docs/business/growth_and_cashflow.md`: they are mostly on free tools, so the pitch to them is the interface, the file rescue and a calm, fair company, at $5. The text below is the earlier thinking, from before this answer.

**For the human:** the first-hand frustration is the edge, so a route the human would use is better than one guessed at. The records lean to 3D-printing makers and mechanism designers (the gears, pistons and bearings entries). Candidates from `dec_routes_server_side`: **sand casting patterns** (distinct, little competition at hobby scale), **CNC and G-code** (the biggest market, crowded, liability), **sheet cutting** (nesting tools exist), **the print splitter** (many tools), and **design-for-manufacture checks** (draft, undercuts, wall thickness: cheap, visual, a good first lens). **Recommended:** pick one flagship route, from what the human needs themself (casting or machining), and start with the cheap checks to prove the pattern; first customers are makers who print and machine their own parts, because the interface is what they want. Also open: whether routes need an online connection that shops will accept.

**The AI's proposal, not approved (`in_3503`):** launch first to **people who sell what they 3D print**, functional and mechanical products rather than sculpted figures. Reported, from search summaries: Etsy has required the seller's own design since June 2025; Fusion's personal licence and Onshape's free plan do not allow selling. Not shown: that these sellers are asking for another CAD. A fit setting per printer in the first release would reopen `dec_mvp_no_routes` and sit beside `dec_clearance_defaults`, which keeps profiles out of the modeler.
