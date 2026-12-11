---
id: dec_typed_numbers_are_read
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2578
date: 2026-12-11
depends_on:
  - dec_typing_standard: this is what "typing a number" means in that standard: which keys a number box takes and what it does with them
---
# A typed number is read, or refused in view; never changed without saying

Found by the customer walkthrough (`sketch-typed-size-mangled`, `constraints-06`, `solids-typed-comma-plus-dropped`, `history-dimension-field-numbers-only`): a number box kept only digits, `.` and `-`, so `10/3` became 103 and `12,5` became 125 with no word. Proposed as "read a decimal comma and simple sums, refuse the rest where it is typed"; the human said to fix it (`in_2578`).

1. **A number box takes digits, one decimal point or comma in each number, `+ - * /` and brackets** (`appendTyped`, `shared/numbers.ts`). `12,5` is 12.5, `10+5` is 15, `20*2` is 40, `(3+4)*2` is 14. A key that would make no sense there (a second point, two signs in a row, `+` first) is not taken.
2. **What is typed is the text, what is used is its value** (`typedNumber`): while a sum is not finished (`10/`) it has no value yet and Enter says so ("is not a number yet") instead of dropping it.
3. **The box of a dimension's bubble** (a real text box) also reads a unit after the number for a length (`2in`, `20 mm`, `3cm`, `1m`) and keeps itself open, red, with the reason in its title, when it cannot read what is typed.
4. **Not built:** names of parameters in these boxes (`h*2`; the formulas of `dec_named_parameters` are in the Parameters panel and the step numbers), letters for units in the operation's own typed number (the letter keys are the tools'), a decimal comma that depends on the language of the page.

## Rationale

Most of Europe types a decimal comma, and every professional CAD program reads sums in a size box; the dropped keys made a ten-times-wrong part from a correctly typed number, which is the one thing a size box must not do.
