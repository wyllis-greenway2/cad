---
id: dec_ai_training_opt_in
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1816
date: 2026-12-03
depends_on:
  - prin_work_never_hostage: rule 9 (no use of people's files to train AI without an explicit opt-in) is the rule this makes concrete
alternative_to:
---
# AI training only on files whose owner opted in; our own data is the main source

The human wanted to keep room for training on users' private files (`in_1814`) and, asked whether opt-in as the default is acceptable and user data a bonus source, said **yes** (`in_1816`). Decided, as the AI proposed:

1. **Private by default, and not trained on.** A file is private, and is not used to train a model, unless its owner opts in.
2. **Opt-in is a program with a carrot,** per project or per account, explained in plain words, revocable **for future training** (a trained model cannot be made to forget; the program says so). A reward (a free AI allowance, a module discount) may be offered. What is contributed, and in what form (de-identified geometry or recipes, no names), is stated.
3. **Never train on a file whose owner did not opt in.** Said on one page.
4. **Our own data is the main source.** For "ask the AI to build a model", the best target is the **recipe** (the operation graph), not a mesh: the engine and its makers (gears, pistons, bearings and the parametric variations of them) can generate unlimited described examples that the company owns outright, with no consent questions. Opt-in user recipes are a bonus.
5. **Inference is not training.** When a person asks the AI to build something, it works on their data for their request. If an outside AI provider processes it, that is said, and terms with no retention and no training on the provider's side are chosen.
6. **Files stored under one promise stay under it:** a later change of policy never moves files that were stored as "not trained on" into training (`dec_grandfathering_goodwill`).

**For the lawyer** (`q_legal_review_before_launch`): rights in files people upload but did not make; files under an NDA or export control; consent rules by region; the AI provider's terms.

## Rationale

A default of silent training would be the kind of hook the human does not want (`prin_carrot_no_stick`); professional customers under an NDA would leave (the research found this complaint about Onshape: `docs/business/market_research.md`); and the company can make better training data itself from the recipes its own engine writes. An opt-in program keeps the door open to user data later, in the user's favour.
