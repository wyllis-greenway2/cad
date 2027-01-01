---
id: dec_proprietary_files
kind: decision
status: accepted
origin: human
human_input: in_4137
date: 2027-01-01
depends_on:
  - dec_feedback_and_friction: the help window attaches the project by default, which the mark has to stop
alternative_to:
---
# A person can mark a file as proprietary

Planned, **not built** (`in_4137`). A file carries a mark, for now a yes or no, that protects it against being shared and against being added automatically to help requests and the like. Later the mark is expected to drive role based access, and maybe encryption and password protection.

The AI's reading, unreviewed, to settle when it is built:
- the picture of the model is left out on its own too, not only the project;
- a person may still attach a marked file to a help request by choosing to;
- the person's own saving and exporting stay as they are (`prin_work_never_hostage`);
- the mark is kept in the file, so it travels with copies of it;
- until roles or encryption exist the app should not word it as security: it stops the app from sending the file, not a person who has it.

## Rationale

The human wants users to have the best control over what is proprietary to them (`in_4137`).
