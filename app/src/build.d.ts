// The build stamp set by vite.config.ts (the commit and its time).
declare const __BUILD__: string;
/** a build for the owner's own preview, with the video trial (`BUILD=1` of `tools/preview.sh`, `q_photo_to_cad`) */
declare const __SCAN_TRIAL__: boolean;
/** A stamp of the kernel's source and libraries (`dec_description_cache`). */
declare const __KERNEL__: string;
declare const __ENGINE__: string;
/** Vite's own: whether the page is served by the dev server. */
interface ImportMeta { readonly env: { readonly DEV: boolean; readonly PROD: boolean } }
