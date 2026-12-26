// The largest piece of Split part (`dec_split_screen`): a box that stands while the lines it made are not yet cut; typed again and
// Update pressed (or Enter), the lines are made afresh.
export function createSplitSize(host: HTMLElement, update: (text: string) => void): { update: (max: string | null) => void } {
  const el = document.createElement("form");
  el.style.cssText = "position:fixed;display:none;left:50%;top:12px;transform:translateX(-50%);z-index:6;gap:8px;align-items:center;padding:8px 12px;background:#fff;border-radius:20px;box-shadow:0 1px 4px rgba(0,0,0,.25)";
  const label = document.createElement("label"), box = document.createElement("input"), go = document.createElement("button");
  label.textContent = "Largest piece";
  box.inputMode = "decimal"; box.style.width = "80px";
  go.type = "submit"; go.textContent = "Update";
  label.appendChild(box);
  box.style.marginLeft = "8px";
  el.append(label, go);
  el.addEventListener("submit", (e) => { e.preventDefault(); box.blur(); update(box.value); });
  host.appendChild(el);
  let shown: string | null = null;
  return {
    update: (max) => {
      if (max === shown) return;
      shown = max;
      el.style.display = max === null ? "none" : "flex";
      if (max !== null) box.value = max;
    },
  };
}
