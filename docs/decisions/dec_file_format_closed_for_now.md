---
id: dec_file_format_closed_for_now
kind: decision
status: accepted
origin: human
human_input: in_1847, in_1848
date: 2026-12-03
depends_on:
  - prin_graph_is_truth: the file is the recipe (the operation graph), which is what would be published later
  - prin_work_never_hostage: the way out of the product stays export in open formats (STEP, STL, 3MF), not the project file
alternative_to:
---
# The project file format stays unpublished for now

**The human decided** (`in_1848`): keep the file format closed for now; the spec can be published later. "Closed" here means **not published and not promised**: there is no public specification, no open reader and no promise of compatibility with other tools. It does **not** mean hidden or protected: the file stays canonical, readable JSON, versioned (`cad-document`, `version` in `next/src/engine/document.ts`), and **no obfuscation or encryption is added to it** (`dec_protection_stack`: no obfuscation, no anti-tamper).

**What carries on unchanged:**
- The way out for a person is export in the open formats (STEP, STL, 3MF), in the base for everyone (`prin_work_never_hostage`); that promise does not rest on the project file.
- The format is documented inside the repository and versioned with a migration for each version, so that publishing later costs little (`q_open_file_format`'s earlier recommendation).
- Module step kinds are inert data in the file; their evaluators ship in the base (`dec_modules_model`).

**What the AI said when the human asked whether closed protects the code and the special abilities** (`in_1847`; the human then decided): little. The code is in the browser either way; a plain JSON format can be read from a saved file in days; routes keep their value in server-side methods and the gear-maker's evaluator ships in the base by design. The decision is the human's and costs little to undo; the AI's earlier points for publishing (trust, the wind-down promise, share-by-link, the STEP bundle) are kept in `q_open_file_format`, which stays open for the later decision.

**What would reopen it:** the launch; a wind-down plan that needs the format published; the share-by-link idea (`dec_growth_levers`); a wish from other tools to read the files; the lawyer's and patent attorney's advice.

## Rationale

The human's choice, made with the AI's honest view that closed adds little protection. It keeps every option: nothing is promised, nothing is hidden, and the spec can be published when it is stable (the rebuild is still changing the step kinds) and when the patent and legal advice is in.
