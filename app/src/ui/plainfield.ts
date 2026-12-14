// A PLAIN TEXT BOX FOR A PHONE (`in_2751`): the keyboard of a phone is the phone's own, and a page can only ask for a kind of it by the box's attributes. ONE place sets them for every box the app makes, so that each asks for the
// short number pad or the plain letter keyboard, and none invites the strip of suggestions (cards, addresses, passwords, the clipboard) or the corrections. It changes nothing a mouse sees. It cannot take the emoji key off a letter
// keyboard, nor shorten that keyboard, nor stop a keyboard app showing its own strip: that is up to the keyboard.

/** What a box holds, which decides the keyboard it asks for:
 *  `number`: digits and a point (the sign comes from a ± button): the short number pad.
 *  `whole`: a count: the digits alone.
 *  `signed`: a number that may need a minus and has no ± button: the number pad where it has a minus, else the plain letter keyboard (the iOS pad has none).
 *  `text`: what is read as units, a sum or the names of parameters (`2in`, `20*2`, `width/2`): the plain letter keyboard.
 *  `name`: a name or a file name or words: the plain letter keyboard. */
export type FieldKind = "number" | "whole" | "signed" | "text" | "name";

let count = 0;
/** iOS (an iPad that says it is a Mac included): its decimal pad has no minus. */
const ios = (): boolean => typeof navigator === "object" && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/**
 * Sets the box's attributes for its kind and returns it. `keepType`: the box is a number box of the page (`type=number`, read with `Number`), whose own keyboard has the minus: its type and pad are left to the phone and only
 * the rest is set. A box of the other kinds is type text (no spinner; a sum, a unit and a decimal comma are read by the app, `dec_typed_numbers_are_read`). The name is neutral and unique, so no box looks like a card, an address
 * or a phone number to the browser or to a password manager.
 */
export function plainField<T extends HTMLInputElement>(input: T, kind: FieldKind, o: { keepType?: true; enterKey?: "done" | "go" | "next" } = {}): T {
  if (!o.keepType) {
    input.type = "text";
    input.inputMode = kind === "number" ? "decimal" : kind === "whole" ? "numeric" : kind === "signed" ? (ios() ? "text" : "decimal") : "text";
  }
  input.autocomplete = "off";
  input.setAttribute("autocorrect", "off"); // (not in the typings; read by iOS and Safari)
  input.autocapitalize = "off";
  input.spellcheck = false;
  if (!input.enterKeyHint) input.enterKeyHint = o.enterKey ?? "done"; // (what the code already set stays)
  input.name = `cad-field-${++count}`;
  input.setAttribute("data-lpignore", "true"); // (password managers: LastPass, 1Password, Bitwarden and the form-type hint)
  input.setAttribute("data-1p-ignore", "true");
  input.setAttribute("data-bwignore", "true");
  input.setAttribute("data-form-type", "other");
  return input;
}
