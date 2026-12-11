// UILayout.js — the game's UI layout: every HUD element, placed and styled in the editor (UI tab).
// The editor rewrites the whole file (POST /api/save-ui) — keep the format. Drawn by js/UI.js;
// game code takes an element by id: UI.get('score').setText('10') — and never positions HUD itself.
//   kind — 'text' | 'panel' | 'bar' | 'button'; anchor — one of 9 screen points ('top-left' …
//   'bottom-right'): x, y go from it to the same point of the element (inward from an edge,
//   signed from the center); w, h — px; numbers are px of a screen UI_REF_HEIGHT tall;
//   colors — '#rrggbb', '' — none; visible: 0 — hidden until the game calls show().
//   Records go in drawing order: later — on top.
const UI_LAYOUT = [
    { id: 'title', kind: 'text', anchor: 'top-left', x: 6, y: 5, text: "Robot Quest", fontSize: 22, color: '#ffffff', shadow: '#0b1a24', alpha: 0.6, visible: 1 },
    { id: 'profile', kind: 'text', anchor: 'top-center', x: 0, y: 8, text: "lowpoly3d", fontSize: 13, color: '#cfe8ff', shadow: '#0b1a24', alpha: 0.8, visible: 1 },
    { id: 'fps', kind: 'text', anchor: 'top-right', x: 20, y: 16, text: "60 fps", fontSize: 12, color: '#ffffff', shadow: '#0b1a24', alpha: 0.5, visible: 1 },
    { id: 'health', kind: 'bar', anchor: 'top-left', x: 20, y: 40, w: 200, h: 12, value: 1, color: '#e05a5a', fill: '#10202c', border: '', radius: 6, alpha: 0.9, visible: 1 },
    { id: 'energy', kind: 'bar', anchor: 'top-left', x: 20, y: 58, w: 200, h: 10, value: 1, color: '#5ad05a', fill: '#10202c', border: '', radius: 5, alpha: 0.9, visible: 1 },
    { id: 'level', kind: 'text', anchor: 'top-left', x: 20, y: 76, text: "lv 1  ·  xp 0  ·  kills 0/3", fontSize: 13, color: '#ffffff', shadow: '#0b1a24', alpha: 0.8, visible: 1 },
    { id: 'quest', kind: 'text', anchor: 'top-right', x: 20, y: 40, text: "Clear the room  0/3", fontSize: 14, color: '#ffe9a8', shadow: '#0b1a24', alpha: 0.9, visible: 1 },
    { id: 'inventory', kind: 'text', anchor: 'top-right', x: 20, y: 62, text: "inventory: empty", fontSize: 12, color: '#cfe8ff', shadow: '#0b1a24', alpha: 0.8, visible: 1 },
    { id: 'toast', kind: 'text', anchor: 'bottom-center', x: 0, y: 74, text: "", fontSize: 16, color: '#ffffff', shadow: '#0b1a24', alpha: 0.95, visible: 1 },
    { id: 'hintPanel', kind: 'panel', anchor: 'bottom-center', x: -10, y: 31, w: 520, h: 19, fill: '#10202c', border: '', radius: 18, alpha: 0.6, visible: 1 },
    { id: 'hint', kind: 'text', anchor: 'bottom-center', x: -14, y: 35, text: "WASD move · Shift run · Space attack · E interact · V next visual variant · K save · L load", fontSize: 10, color: '#ffffff', shadow: '', alpha: 0.6, visible: 1 },
    { id: 'visual', kind: 'button', anchor: 'bottom-right', x: 20, y: 24, w: 230, h: 40, text: "Visual variant…", fontSize: 16, color: '#ffffff', fill: '#3a5f7a', border: '', radius: 10, alpha: 1, visible: 1 },
];
