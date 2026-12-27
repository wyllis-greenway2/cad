// Whether the device says it is short of memory (Chrome and Edge say; other browsers do not, and are taken as not). What is kept only to make going back quick is held tighter there.
export const lowMemory: boolean = ((globalThis as { navigator?: { deviceMemory?: number } }).navigator?.deviceMemory ?? 8) <= 4;
