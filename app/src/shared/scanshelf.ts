// A scan as "Your scans" keeps it (`dec_scan_reopen`).
export interface ShelfScan { id: string; method: "sketch" | "three" | "views"; /** when it was last made, ms */ at: number; /** a small picture of it, as a data address */ thumb: string; /** the scan itself (`compiler/scansaved.ts`) */ scan: string }
