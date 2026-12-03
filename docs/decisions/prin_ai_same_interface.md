---
id: prin_ai_same_interface
kind: principle
status: accepted
origin: human
human_input: in_1816
date: 2026-12-03
depends_on:
  - prin_input_agnostic: the input layer turns raw input into a small set of intents that tools see; an AI is one more source of those intents
  - prin_graph_is_truth: the operation graph is what is saved, so whoever gave the input, the steps and the history are the same
alternative_to:
---
# An AI uses the same handles a person does

Stated by the human (`in_1816`). The product is to have an AI interface (so a person can ask the AI to build models) and it is **positioned exactly the same as the human interface**: the AI has handles in the app to operate exactly as a human does; **the app does not know or care whether an input came from a person or an AI.** The file's trace and history therefore come out the same, with no extra work. Humans and AIs can always do the same things and help each other: a person can carry on from what an AI made and an AI from what a person made, in one file, with one history.

What this rules out: a second path for the AI into the model (a private API that makes geometry directly, steps no person could make, or a hidden kind of step); a feature that only an AI or only a person can reach; a history that shows who did a step as a different kind of thing. (Whether a step is *labelled* with its author, for the person's information, is a separate choice and does not change what the step is.)

Not decided: which AI, what it costs or which module it belongs to, how it is trained (`dec_ai_training_opt_in`), and the AI's own screen.

## Rationale

The human's reasoning (`in_1816`): one interface means one thing to build, test and keep right, the history falls out for free (`prin_graph_is_truth`), and a person and an AI can pick up each other's work. It also keeps the AI honest: whatever it makes is an ordinary editable model, never a result a person cannot change. It extends `prin_input_agnostic` (intents, not devices) to a new kind of input.
