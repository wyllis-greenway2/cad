// What is said when a model is too big for the app to work out (`dec_work_limits_hold` section 4, `in_3488` answer 9), and how an error that means "out of memory" is told from the others. Shared by the kernel's
// interpreter (a step that ran out), the kernel's other end (a thread that failed or was lost) and the page.

/** The words of a step or an export that ran out of memory. They hold "too big for the kernel's memory": that is what restarts the thread and tries once more (`kernel-async.ts`). */
export const TOO_BIG_SAID = "the model is too big for the kernel's memory: use fewer or simpler parts";

/** The words the browsers, the WebAssembly memory and the kernel's library use when there is no more memory. */
const MEMORY = /out of memory|\bOOM\b|cannot enlarge memory|allocation failed|allocation size overflow|bad_alloc|OutOfMemory|too big for the kernel's memory/i;

/** Whether an error (thrown, or already turned into text) says that memory ran out. */
export const isMemoryError = (e) => MEMORY.test(e instanceof Error ? `${e.name}: ${e.message}` : String(e));

/** A stop of the WebAssembly itself (not an ordinary refusal): the thread that had it is not used again. */
export const isKernelStop = (e) => /Aborted\(|RuntimeError|memory access out of bounds|unreachable/.test(String(e));
