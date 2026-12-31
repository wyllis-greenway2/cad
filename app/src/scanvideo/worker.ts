// The cleanup's thread (`thread.ts` is the other end): it keeps the scan and cleans it as often as asked.
import { scanned, cleaned, type CleanChoice, type Scanned } from "./compiler/clean.ts";

let scan: Scanned | null = null;
const scope = self as unknown as { onmessage: ((e: MessageEvent<{ positions?: Float32Array; choice?: CleanChoice }>) => void) | null; postMessage(reply: unknown): void };

scope.onmessage = ({ data: { positions, choice } }) => {
  try {
    if (positions) { scan = scanned(positions); scope.postMessage({ size: scan.size, within: scan.within, width: scan.width }); }
    else if (scan && choice) scope.postMessage({ result: cleaned(scan, choice) });
  } catch (e) { scope.postMessage({ error: String(e) }); }
};
