import type { ExportQuality, ExportResult, KernelGraph, KernelResult, StepResult, ViewsResult } from "../adapter.ts";
import type { ViewRequest } from "../../../operation/drawing.ts";
export const KERNEL_NAME: string;
export function init(options?: object): Promise<unknown>;
export function evaluate(graph: KernelGraph, tess?: { tolerance: number; angular: number }): KernelResult;
export function exportMesh(graph: KernelGraph, quality: ExportQuality): ExportResult;
export function exportStep(graph: KernelGraph, bodies?: string[], unit?: "in", schema?: "ap203" | "ap214" | "ap242" | "brep" | "iges" | "iges-solids", names?: Record<string, string>): Promise<StepResult>;
export function exportViews(graph: KernelGraph, requests: ViewRequest[]): ViewsResult;
export function heapBytes(): number;
