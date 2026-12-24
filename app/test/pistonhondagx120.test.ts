export {};
// One third of the Honda piston tests (the body is in `test/lib/pistonhonda.body.ts`): this file builds GX120 and GX200, so that the kernel's memory is one process's for fewer engines.
(globalThis as { PISTON_ONLY?: string }).PISTON_ONLY = "GX120,GX200";
await import("./lib/pistonhonda.body.ts");
