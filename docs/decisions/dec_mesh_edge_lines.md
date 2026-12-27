---
id: dec_mesh_edge_lines
kind: decision
status: accepted
origin: human
human_input: in_3785
date: 2026-12-27
---
# Mesh bodies have no edge lines unless asked for

Edge lines stay as they are for exact bodies. Mesh bodies are an exception: none are drawn on them, with a setting that turns them on,
off by default. The AI's choices: it is **Settings, View, Mesh edge lines**; "Edge lines" hidden hides these too; carved bodies count as
mesh bodies; a mesh imported as an exact solid does not.

## Rationale

A dense mesh turns sharply almost everywhere, and the lines cover its shape. They are sometimes useful to see.
