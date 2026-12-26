# Competitor analysis (`in_3631`, 2026-12-26)

**Research, not decisions.** Builds on `market_research.md`. **"Read"** means the vendor's page was fetched and read on 2026-12-26; **"searched"** means only a search summary was seen (not a source for a number until read). Prices exclude tax and change often.

## The short answer

- **Selling on a free tier is ruled out** at Onshape and Shapr3D (read) and, searched only, at Fusion.
- **It is not ruled out elsewhere.** FreeCAD is free for commercial use. SolidWorks Makers is $48 a year and allows selling up to $2,000 a year. Plasticity is $175 once with commercial use. So "commercial use allowed" at $49 a year does not stand out alone.
- **The customer page already exists** at the higher end (ShapeDiver, Configurator.Tech). No cheap self-serve tool was found that does all of it for a small seller. Not found is not proof of a gap.
- **Name-text personalising is already cheap** (PressPrint Lab, Printago, free customizers). A customer page has to do more than put a name on a part.

## CAD programs

| Program | Price | May you sell what you make? | Limits that matter | Seen |
|---|---|---|---|---|
| Fusion, personal | Free; paid about $680 a year | No: non-commercial, under $1,000 revenue a year | 10 editable documents; becomes "Fusion Starter" on 2027-01-28 | searched |
| Onshape | $0; $1,500; $2,500 per user a year | Free: no | Free documents are public, and others get a licence to copy and **sell** them (documents from 2018-08-07) | read |
| Shapr3D | $0; Solo $199.99; Studio $449.99 per editor, a year | Free: no | Free: 2 projects, basic 3MF and STL only | read |
| SolidWorks Makers | $48 a year or $15 a month | Yes, up to $2,000 a year | Watermarked files open only in Makers; Windows | read |
| Plasticity | Indie $175, Studio $299, once | Yes on both; not in the 30-day trial | The page disagrees with itself on Indie STEP export | read |
| FreeCAD | Free | Yes | None on licence; hard to learn (earlier research) | read |
| OpenSCAD | Free (GPL) | Not stated on the page read | Models are written as code | read (partly) |
| Tinkercad | Free | Unclear | Beginner tool | searched |
| Alibre Atom3D | About $199 once | Unclear | Windows | searched |

**Printer fit:** no built-in printer-calibrated fit was seen in the pages read. They were pricing and licence pages, so this says little.

Sources: https://www.onshape.com/en/pricing, https://www.onshape.com/en/legal/terms-of-use, https://www.shapr3d.com/pricing, https://www.shapr3d.com/terms-and-conditions, https://www.3ds.com/store/faq/makers, https://www.plasticity.xyz/buy, https://wiki.freecad.org/License, https://openscad.org/about.html

## The customer page: who already does it

| Tool | What it does | Price | Gap against the draft plan | Seen |
|---|---|---|---|---|
| ShapeDiver | Buyer configurator from Grasshopper models; price and production files per order | from €199 a month billed yearly; Shopify plug-in €199 more; WooCommerce free | Price; needs Grasshopper | read |
| Configurator.Tech | Buyer configurator with live price; STL and STEP | $800 or $8,800 setup, $99 a month minimum, 0.9 to 1.9% of orders | Price; a setup project | read |
| Kickflip | Shop product customiser with live price | $59 a month plus up to 1.95% | No 3D mesh output mentioned | read |
| Zakeke | 2D and 3D personaliser | about $70 to $300 a month plus a share | 3D print file not shown | searched |
| Printago | Order text fills an OpenSCAD, CadQuery or build123d model, then prints | first slot free, then from about $3.67 a slot a month | No buyer page of its own; models are code | read |
| PressPrint Lab | Seller types a name, gets an STL from its model library | from $8 a month | No buyer page; its models | read (page description only) |
| MakerWorld and Thingiverse customizers | Free customizer on a model site | free | Not in the seller's shop; no price | searched |

Sources: https://shapediver.com/pricing, https://apps.shopify.com/shapediver-3d-configurators, https://configurator.tech/pricing-page/, https://gokickflip.com/pricing, https://printago.io/features/parametric-parts, https://printago.io/pricing, https://pressprintlab.com/, https://www.zakeke.com/comparisons/kickflip-vs-zakeke/

## What sellers say (searched only)

- **For:** Etsy's rules push sellers toward their own designs; licence terms (non-commercial files, lapsing memberships) are the most common complaint found.
- **Against:** no seller was found complaining that fit differs between printers, or that CAD blocks custom orders. Free name-keychain generators are plentiful.
- **Etsy's rule:** the help page read says 3D printed items must be produced with such tools and that reselling is listing an item you were not involved in designing or making (https://help.etsy.com/hc/en-us/articles/360024112614). The stricter "seller's original design" wording is on https://www.etsy.com/legal/creativity/, which refused the fetch: **open it in a browser before quoting it.**
- **Where to find sellers to interview** (check each one's rules first): https://community.etsy.com/, https://forum.bambulab.com/, https://forum.prusa3d.com/, print-farm Discords.

## What this means (the AI's reading, not decided)

1. **Against CAD programs**, the case is the combination: easy to learn, commercial use with no revenue cap, private files, full export, a low price. Each alone is offered by someone.
2. **Against configurators**, the possible opening is self-serve and flat-priced: your own model in, a buyer page, a live price and a print file on the order, without Grasshopper, code or a setup fee. The draft plan's guess of $15 to $30 a month sits well under the full tools.
3. **The biggest unknown is demand**, which more searching will not settle. Ask sellers.

## To correct or re-check

- `market_research.md` and `dec_positioning_and_market` say Shapr3D has no hobbyist tier and give about $299 a year for Pro. The page read now shows Solo at $199.99 and no Pro plan. The accepted entry was not edited.
- Autodesk, Tinkercad and Alibre refused automated reads (access denied or a bot check), as did MakerWorld. Check them in a browser.

## Complaints by program (`in_3632`; searched only, anecdotal)

Search summaries of forums and review sites; no page opened, many undated. Older findings are in `market_research.md`.

| Program | Complaints | A source |
|---|---|---|
| Fusion | freezes and stutter; needs the internet to save; weak assembly joints and motion; awkward CAM post-processors | https://capterra.com/p/178416/Fusion-360/reviews/ |
| Shapr3D | import and export broken after updates; bugs; price too high for private people; subscription lapse and renewal trouble | https://discourse.shapr3d.com/t/shapr3d-is-riddled-with-bugs-and-only-getting-worse/42333 |
| Onshape | slow on very large imports; needs a good connection; free-plan changes and public documents; no middle tier | https://www.capterra.com/p/164681/Onshape/reviews/ |
| SolidWorks | freezing (one Makers post, March 2025); crashes, hard install, cost, Windows (general SolidWorks reviews) | https://forum.solidworks.com/forum-solidworks/tkWN9eQ1SLe1iXr6YXwglg/solid-works-for-makers-freezing-up |
| FreeCAD | confusing interface; bugs block work; sketcher; fragile references after changes | https://hackaday.com/2024/11/20/freecad-version-1-0-released |
| Tinkercad | outgrown on complex work; shapes only; no check for print problems; import size limits | https://www.g2.com/products/Tinkercad/reviews |
| Plasticity | no parametric history (users disagree whether it should have one) | https://plasticity.canny.io/feature-requests/p/parametric-history |
| Alibre | features held for dearer tiers; rising costs; unclear error messages; weak complex surfaces (mostly Alibre Design, not Atom3D) | https://www.capterra.com/p/172312/Alibre-Design/reviews/ |

### The source pages, read (`in_3633`, 2026-12-26)

Single users' complaints, not a measure of how common they are. Capterra pages: only the reviews shown on the first load.

| Program | Read on the page | Date of complaint | Source read |
|---|---|---|---|
| Fusion | slow after some commands and on complex designs; freezes; cannot save offline; interface takes learning; weak for organic shapes; paid Flex tokens expired unused | 2025 to Dec 2026 | Capterra |
| Shapr3D | one long thread: STEP export names wrong, leftover measure handles, too many clicks, body-list bugs, slow support (a reply could not reproduce some); another user: import and export dialogs closing after an update (iPad) | Aug, Oct 2026 | two forum threads |
| Onshape | slow with very large imports; no offline work; slow to open sometimes; snapping in context; assembly placement; no 3D section view in drawings; 3D mouse trouble | 2025 to Aug 2026 | Capterra |
| FreeCAD | a chamfer breaks when an earlier one is deleted; hard to learn without tutorials (others say 1.0 is much better) | Nov 2024 comments | Hackaday |
| Plasticity | users ask for editable history; others argue against it | 2023 to 2025 | plasticity.canny.io |
| Alibre Design | fillets hard to get accepted; default settings do not persist; drawings a headache; crude surfacing | 2025 to 2026 | Capterra |

**Not read:** SolidWorks forum and G2 (Tinkercad) refused the fetch; the Onshape forum redirects to a sign-in host that is not allowed. SolidWorks and Tinkercad complaints above stay searched only.

### Complaints against this app (`in_3634`; code read, nothing run; the changes are the AI's proposals, none approved)

| Complaint elsewhere | In `app/` now | Possible change |
|---|---|---|
| Import loses faces without saying (large STEP files, earlier research) | `readStep` keeps only solids: loose surfaces are dropped silently when the file also has a solid | Say what was left out |
| Cannot work offline (Fusion, Onshape) | edits are kept in the browser; no service worker found, so the page may not load offline | Make the app load offline |
| Browser-kept work | no `navigator.storage.persist()` call found: a browser may clear it | Ask the browser to keep it |
| Exported names wrong (Shapr3D) | STEP and 3MF carry body names; the file name is the body's only when one selected body is exported | Probably none |
| Export format not remembered (Shapr3D) | resets to Project, on purpose (`in_1083`) | Only if the human reverses that |
| Too many clicks to colour (Shapr3D) | about 5 actions | A shorter way |
| No section view in drawings (Onshape) | missing; planned (`dec_drawings`) | Build it |
| No print check (Tinkercad) | thin walls and open edges are reported; no gap check, no single check | One check before export |
| Chamfer breaks on delete (FreeCAD) | the failing step is left out and reported | Test it by hand |
| Freezes on large files | STEP is read in a worker with Cancel; no percentage | Test with a large file |
