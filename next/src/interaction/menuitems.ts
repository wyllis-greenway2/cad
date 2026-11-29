// The right-click ring: every tool, in groups, then Select and View (`dec_three_surfaces`). Plain data; what an item does is the page's (`main.ts`).
import type { MenuItem } from "../ui/menu.ts";
import { GROUPS, TOOLS } from "./toolspec.ts";

/** every tool, always shown and always chosen: by group, and the words in a tooltip (`dec_three_surfaces`) */
export const menuItems = (wireframe: boolean): MenuItem[] => [
  ...GROUPS.map((g) => ({
    id: `group:${g.id}`,
    label: g.label,
    icon: g.icon,
    children: TOOLS.filter((t) => t.group === g.id).map((t) => ({ id: `tool:${t.id}`, label: t.label, icon: t.icon })),
  })),
  {
    id: "group:select",
    label: "Select",
    icon: "selectBox",
    children: [
      { id: "select:box", label: "Box select", icon: "selectBox" },
      { id: "select:faces", label: "All faces", icon: "pushpull" },
      { id: "select:edges", label: "All edges", icon: "line" },
      { id: "select:vertices", label: "All corners", icon: "coincident" },
    ],
  },
  {
    id: "group:view",
    label: "View",
    icon: "eye",
    children: [{ id: "view:wireframe", label: wireframe ? "Solid" : "Wireframe", icon: "wireframe" }],
  },
];
