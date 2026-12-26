# Market research for the business layer (2026-12-03)

What was looked up while the business layer was discussed (`in_1793` to `in_1809`), kept so the decision entries can point here and not repeat it. **Everything below is from web searches (vendor pages, support articles, forum posts, blogs): anecdotal, not a survey.** Each point says whether a source was seen (`sourced`) or is the AI's background knowledge (`general`, to be checked). Pages change often: re-check before quoting a price or a limit in public. The source rows are in `docs/sources/README.md` (status `searched`: only search results were seen, none of the pages was opened in full).

## Competitors and what they restrict

| Product | Restriction found | Status |
|---|---|---|
| Shapr3D, free (Basic) | Export is low-resolution STL and 3MF only; STEP, IGES, X_T and high-resolution export are paid; about 2 projects (sources disagree on the number) | sourced (pricing page, forum; staff said the free STL "is how it should look") |
| Shapr3D, paid | About $21 to $37.50 a month or $299 a year (sources disagree); no hobbyist tier; a 52-reply forum thread asks for one | sourced |
| Fusion, personal use (becoming "Fusion Starter") | Free for non-commercial use under $1,000 a year of revenue; 10 active editable documents; limited CAM (no official detail found); DXF removed from the export menu; STL and STEP stay | sourced (Autodesk pages) |
| Fusion, after a lapse | Files become read-only; "Basic Access" lets you view, see earlier versions and export (desktop; web download if permitted); some users report they could not export and used an archive export | sourced |
| Onshape, free | Every document is public, no private option; commercial use on the free plan is argued over in the forum; the private allowance and a 5 GB limit were dropped at some point | sourced |
| SolidWorks for Makers | About $48 a year, non-commercial, selling allowed only under $2,000 a year of revenue; no upgrade path to a commercial licence; files watermarked and open only with a Makers licence (neutral formats are exempt); the cloud version needs the internet, the desktop one allows 30 days offline; desktop is Windows only and has no CAM, simulation or add-ins; auto-renews, 15-day refund | sourced (3ds.com FAQ and pages) |
| FreeCAD | The topological naming problem is reduced in 1.0, not solved, and fillets and chamfers in the middle of a history stay fragile; hard to learn, scarce tutorials | sourced |

## What users complain about (forums; most Reddit pages did not come up)

- **Lost work (loudest):** Fusion's cloud-first saving: files that vanish after a crash, old timestamps, "three days of work lost", corrupt-file messages after an update; Autodesk acknowledged a data-corruption issue in a 2021 notice. Users ask for local save and for a local mode for export-controlled work. sourced
- **Takebacks:** the 2020 Fusion personal-use cut ("a major nerf" in a Prusa forum thread title); hobbyists lost SolidWorks conversion; a headline in 2022 says Fusion's local simulation was being removed; a fee increase that arrived only as an invoice. sourced (some only as headlines)
- **Slowness:** Fusion slow to open and save; Onshape slow on large assemblies, renders the whole model while zoomed in on 1%, no published limit. sourced
- **Usability gaps:** FreeCAD hard to use; Fusion's interface changes between versions and its focus is drifting to CNC; the usual path is Tinkercad, then Fusion, then FreeCAD, with nothing in the middle; Linux users are told to use Onshape. sourced

## Files: where they come from, what goes wrong

- Thingiverse is mostly STL; Printables creators often attach STEP or F3D; MakerWorld defaults to 3MF; GrabCAD is mostly STEP and native files; suppliers (McMaster-Carr, TraceParts, Wurth) give STEP. McMaster's licence is reported to forbid using its models for 3D printing or fabrication: **check before any supplier parts library** (`dec_parts_*` has not been read against this). sourced; no popularity data found.
- STL-only uploads cannot be remixed ("no STEP, not remixable"); a "has source files" filter is asked for. sourced (forum)
- STL has no units (an inch model comes in 25.4 times small); holes, non-manifold edges, inverted faces. Imports that hang or fail on large STEP files (FreeCAD, Shapr3D, Inventor, Fusion reports); OpenCASCADE developers say healing settings matter. Silent loss: missing faces or sections after a STEP import with no message. sourced
- STEP and IGES carry the shape, not the history, sketches or constraints; this is inherent. Converters that wrap an STL's triangles in a STEP file give no real cylinders. Shapr3D's own `.shapr` carries history but is hard to open elsewhere (it runs on Parasolid; X_T is paid); SolidWorks files are read only by commercial SDKs (ODA, HOOPS) and an alpha library that reads metadata only; nothing found on whether Fusion's `.f3d` is documented. sourced

## Mesh to CAD (the bar for the restore tool)

Only academic sources were found: the pipeline is to detect planes, cylinders, cones and spheres from curvature, then find which faces touch and trim them into a valid solid; **smooth blends (fillets) are the unsolved part** ("manual post-processing is always required", a 2025 paper). Nothing was found on Fusion, FreeCAD or Geomagic Design X, so **the commercial bar is unknown**: a follow-up search is needed. The vertices of a coarse mesh lie on the true surface (only the flat triangles between them cut across), which is why planes, cylinders, cones and spheres can be recovered closely. general

## STEP and embedded data

SolidWorks reads user-defined attributes from STEP into custom properties (documented). A Fusion forum user says Fusion cannot attach metadata to specific faces or edges on export. Nothing was found on FreeCAD, Fusion or others keeping header comments or custom data. The header allows free text and `/* */` comments by syntax. **The real requirement is that other programs do not choke on the extra data**, not that they keep it (our own importer reads the file's bytes); see `q_step_embedded_history`. sourced for SolidWorks, otherwise unknown.

## Not found, to look up if it matters

Which sites people download from most; Cults3D; Plasticity and SolveSpace; Reddit threads in full; Fusion's CAM limits in detail; what Shapr3D does with projects over its free limit; what Onshape does to private documents on a downgrade; the commercial mesh-to-CAD tools.

## Update 2026-12-24 (`in_3435`): the landscape and the gaps

Search results only; direct page reads were refused by the session's network, so **nothing here is verified on a vendor page**. The segments and the recommendation are the AI's (not decided; `q_first_customer_and_route` stays open).

- **Fusion changes on 2027-01-28:** four plans (Starter, Standard, Professional, Enterprise); personal use becomes Fusion Starter and stays free for non-commercial use. A launch offer: Professional at $680 a year against a $1,150 list price, locked to January 2029, ending 2027-01-27. Starter's limits under the new name were not found.
- **List prices seen:** SolidWorks $2,820 / $3,456 / $4,716 a year; Makers about $48 a year; Onshape Standard $1,500, Professional $2,500; Shapr3D Pro $299 a year; Plasticity $175 / $299 once; Rhino $995 once; Alibre Atom3D $199 once (one source). The non-commercial revenue caps: Fusion $1,000, SolidWorks Makers $2,000.
- **Not in the earlier list:** Alibre Atom3D (a cheap commercial parametric modeler), and browser AI text-to-CAD tools (CADAM, CADlingo).
- **The AI's reading of the gap:** people who sell a little (prints, parts, jigs) are over the free tiers' non-commercial terms and far under the professional prices. FreeCAD and Alibre are what they can use today. Untested with any user.

## What small sellers likely need (`in_3436`; the AI's view, not decided, untested)

**Corrected (`in_3437`): the current app is `app/`, not `next/`; the first version of this note described `next/`.** Seen in `app/` by reading and searching, nothing run: hollow, revolve, loft, sweep, pattern, mirror, holes, named parameters with formulas, measuring, import of STEP, IGES, STL, 3MF, OBJ, BREP, FCStd, SVG and DXF (with mesh hole filling), export of STEP, IGES, STL, 3MF, OBJ and BREP, a browser autosave, gears, bearings, cams, pulleys and sprockets, and a laser-outline route. Text exists (the human, `in_3438`; the search missed it) and logos do not. Not found: modelled screw threads (not confirmed either way), accounts, payment, cloud save. Accounts, payment and cloud save are planned with a server (`in_3438`). The open work for sellers is proof of reliability and ease, and logos.

Position: commercial use, private files, approachable, $49 a year. Capture: interviews, then a few founder users, then share links, printing-community models and search pages for named problems.

## Differentiators proposed (`in_3438`; the AI's ideas, none approved)

In the AI's order: (1) printer-calibrated fits, applied at export with the model left nominal; (2) a "will it work" check over a mechanism's whole motion (builds on motion, contact and clearance in `app/`); (3) a gear doctor: a broken or meshed gear back to a real parametric gear; (4) a drive designer from ratio, space and motor; (5) motor, bearing and insert seats in one step. Liked by the human already: gears and the part doctor (not a decision to build). **Rivals, searched only:** online gear generators are common (some with strength ratings), and Fusion's Convert Mesh already rebuilds flat and cylindrical faces, so neither gears nor mesh-to-solid alone is unique. Sources: https://makegears.com/about, https://www.3d-scantech.com/3d-scan-reverse-engineering-software-step-export/, https://www.optimumarc.com/blog/stl-to-step/, https://lightning-studio.org/blog/tolerances-for-functional-parts/.

## Pain points, second pass (`in_3439`; search results only)

**Found:** clearances change with printer, filament and even a slicer update; printed gear trains trade backlash against binding and take repeat prints; MakerWorld's customizer needs OpenSCAD code; broken-part rebuilding by calipers is tedious; FDM parts break along layers. Reddit threads did not come up; nothing found on sellers' version control. **Rivals to watch:** OwlCAD (browser, beta, clearance presets and printer profiles, reported) and a SolidCraft plugin that saves a printer's clearance, so presets alone are not new.

**The human's idea (`in_3439`):** clearance families that re-adjust for another printer or machine. It goes further than the accepted `dec_parts_tolerance` (a fit offset with presets in the manufacturing version); `dec_clearance_defaults` keeps profiles out of the modeler, so it would sit in the manufacturing module.

**The AI's ideas, none approved:** fits named by behaviour and refitted on a shared file; a test print cut from just the risky joint; hardware swap with the seat following; a no-code customer customizer from parameters; a check of every size in a range before selling; a revision diff that says which pieces to reprint; a gear or profile from a flatbed scan; marking where a print broke.

## The human's part splitter idea (`in_3440`; search results only)

**Not new:** automatic bed-fit splitting with pegs, dowels or dovetails is offered by browser tools and Blender add-ons (https://github.com/mitsinsar/dovetail, https://printpal.io/tools/3d-model-splitter, https://www.blendernation.com/2026/09/29/plan-your-3d-prints-with-bed-fit-splitter/), and a Fusion script is reported (https://printbusters.io/fusion-360/split-bodies-for-printing). **The AI's view, not decided:** worth having, not a reason to switch by itself; it could differ by working on the exact model (re-split when the part or bed changes, seams kept off holes and thin necks, keys using fit families, a numbered assembly guide). It matches the earlier reading in `dec_routes_server_side` (less valuable: many tools exist).

## Tools few others have (`in_3441`; the AI's ideas, none approved)

(1) Rules that stay true: a person states what must hold (a gap, a least wall, a part clears through its motion, fits the bed) and every edit and size variant is checked; searches found this in benchmarks of AI CAD, not as a feature of a CAD program. (2) An assembly check: can each part and screw be put in and reached, with build steps (a Blender add-on does part of it: https://github.com/azg-dev/assembly-order-check). (3) Design around a real object from a scan or photo. (4) Print time and cost shown while editing. 3 and 4 were not searched.

## How close `app/` is to "rules that stay true" (`in_3442`; read, not run; not decided)

Largely there for motion clearance: hard bodies with one model-wide clearance are re-checked after every replay, a warning only (`dec_hard_bodies`); motion and contact step through poses; wall thickness and clearance can be measured. The human's idea: a ghost shape of a part's whole motion as the constraint. Not found: a swept-motion shape, a saved list of rules, a clearance per pair, checking across parameter values.

## Newer (`in_3631`, 2026-12-26)

`competitor_analysis.md` has vendor pages read directly. The Shapr3D price and "no hobbyist tier" above are out of date.
