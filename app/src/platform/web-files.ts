// The web implementation of files and storage (`dec_platform_web_portable`): a download for saving, a file picker for opening, and the browser's local storage (used for small settings such as the scroll mode; a project is never kept there, every load starts fresh).
// The File System Access API is not used (Safari and mobile web views lack it). A desktop or mobile wrapper provides its own version of these two services.
export interface FileService {
  /** Offer `text` to the user as a file called `name`. */
  save(name: string, text: string): void;
  /** Offer `bytes` to the user as a file called `name` (`type`: its media type). */
  saveBytes(name: string, bytes: Uint8Array, type: string): void;
  /** Let the user choose a file; resolves to its text, or null if they cancel. */
  open(): Promise<string | null>;
  /** Let the user choose a file of the kinds in `accept` (extensions, comma separated); resolves to its name and bytes, or null if they cancel. */
  pick(accept: string): Promise<{ name: string; bytes: Uint8Array } | null>;
  /** Several files at once; none chosen, an empty list. */
  pickMany(accept: string): Promise<{ name: string; bytes: Uint8Array }[]>;
}
export interface KeyValueStore {
  get(key: string): string | null;
  /** False when it could not be kept: storage full or unavailable. */
  set(key: string, value: string): boolean;
}

const download = (name: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const webFiles: FileService = {
  pick(accept) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.addEventListener("change", () => {
        const f = input.files?.[0];
        if (!f) return resolve(null);
        void f.arrayBuffer().then((b) => resolve({ name: f.name, bytes: new Uint8Array(b) }), () => resolve(null));
      });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  },
  pickMany(accept) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.multiple = true;
      input.addEventListener("change", () => {
        void Promise.all(Array.from(input.files ?? ([] as File[]), (f: File) => f.arrayBuffer().then((b) => ({ name: f.name, bytes: new Uint8Array(b) })))).then(resolve, () => resolve([]));
      });
      input.addEventListener("cancel", () => resolve([]));
      input.click();
    });
  },
  save(name, text) { download(name, new Blob([text], { type: "application/json" })); },
  saveBytes(name, bytes, type) { download(name, new Blob([bytes as BlobPart], { type })); },
  open() {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json,.cad";
      input.addEventListener("change", () => {
        const f = input.files?.[0];
        if (!f) return resolve(null);
        void f.text().then(resolve, () => resolve(null));
      });
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  },
};

export const webStore: KeyValueStore = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; } // (storage full or unavailable: the caller says so where it matters)
  },
};
