/** Styles for the designer overlay, insert palette and properties panel; installed once per document. */
export const DESIGNER_CSS = /* css */ `
.studio-design { position: relative; outline: none; cursor: default; }
.studio-design af-root { user-select: none; }
.studio-design af-root * { cursor: default !important; }
/* Conditional content stays visible while designing, but dimmed */
.studio-design af-root af-show[hidden] { display: contents !important; }
.studio-design af-root af-show[hidden] > * { opacity: .45; }
.designer-layer { position: absolute; inset: 0; pointer-events: none; z-index: 10; }
.designer-hover, .designer-selection { position: absolute; border-radius: 4px; box-sizing: border-box; }
.designer-hover { border: 1px dashed var(--s-accent, #1f5fbf); }
.designer-selection { border: 2px solid var(--s-accent, #1f5fbf); background: color-mix(in srgb, var(--s-accent, #1f5fbf) 6%, transparent); }
/* square at the top, where the label and the actions sit on the border like tabs */
.designer-selection { border-top-left-radius: 0; border-top-right-radius: 0; }
.studio-design:focus-visible .designer-selection { box-shadow: 0 0 0 2px color-mix(in srgb, var(--s-accent, #1f5fbf) 35%, transparent); }
.designer-label {
  position: absolute; left: -2px; top: -1.6em; padding: 1px 6px; border-radius: 3px 3px 0 0;
  font: 11px/1.4 var(--vscode-font-family, system-ui, sans-serif); white-space: nowrap;
  background: var(--s-accent, #1f5fbf); color: #fff;
}
/* The selection label doubles as the drag handle for moving */
.designer-label { pointer-events: auto; cursor: grab; }
.designer-label::before { content: "⠿ "; opacity: .8; }
.designer-drop-line { position: absolute; background: var(--s-accent, #1f5fbf); border-radius: 2px; box-shadow: 0 0 0 1px #fff; }
.designer-drop-box { position: absolute; border: 2px dashed var(--s-accent, #1f5fbf); border-radius: 4px; background: color-mix(in srgb, var(--s-accent, #1f5fbf) 10%, transparent); }
.designer-drop-line[hidden], .designer-drop-box[hidden] { display: none; }
/* Interactive controls above the preview */
.designer-tools { position: absolute; inset: 0; pointer-events: none; z-index: 11; }
.designer-tools > * { pointer-events: auto; }
.designer-tools > .designer-announce { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.designer-tools .designer-inline {
  position: absolute; box-sizing: border-box; padding: 2px 4px; resize: none; overflow: hidden;
  border: 2px solid var(--s-accent, #1f5fbf); border-radius: 3px; background: var(--vscode-input-background, #fff); color: inherit;
  box-shadow: 0 2px 8px rgb(0 0 0 / .2);
}
.designer-tools .designer-handle {
  position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; padding: 0; border-radius: 50%;
  border: 2px solid #fff; background: var(--s-accent, #1f5fbf); box-shadow: 0 0 0 1px var(--s-accent, #1f5fbf), 0 1px 4px rgb(0 0 0 / .3);
  cursor: grab; touch-action: none;
}
.designer-tools .designer-handle[data-dragging] { cursor: grabbing; transform: scale(1.2); }
.designer-handle:focus-visible { outline: 2px solid var(--s-accent, #1f5fbf); outline-offset: 3px; }
.designer-handle:is(:hover, :focus-visible, [data-dragging])::after {
  content: attr(data-coords); position: absolute; left: 50%; top: 22px; transform: translateX(-50%); white-space: nowrap;
  font: 11px/1.4 var(--vscode-font-family, system-ui, sans-serif); padding: 1px 5px; border-radius: 3px; background: #1d2433; color: #fff;
}
/* "+" at the selection or at the end of the item */
.designer-tools .designer-plus {
  position: absolute; width: 22px; height: 22px; margin: -11px 0 0 -11px; padding: 0; box-sizing: border-box; border-radius: 50%; cursor: pointer;
  border: 2px solid #fff; background: var(--s-accent, #1f5fbf); box-shadow: 0 1px 4px rgb(0 0 0 / .3);
}
/* the cross is drawn, not a glyph: font metrics would put it off center */
.designer-tools .designer-plus::before, .designer-tools .designer-plus::after {
  content: ""; position: absolute; left: 50%; top: 50%; width: 10px; height: 2px; margin: -1px 0 0 -5px; border-radius: 1px; background: #fff;
}
.designer-tools .designer-plus::after { transform: rotate(90deg); }
.designer-tools .designer-plus[hidden] { display: none; }
/* Actions on the selection, above its top right corner (the label sits top left) */
.designer-tools .designer-selection-actions {
  position: absolute; transform: translate(-100%, -100%); display: flex; gap: 1px; padding: 1px; border-radius: 3px 3px 0 0;
  background: var(--s-accent, #1f5fbf);
}
.designer-tools .designer-selection-actions[hidden], .designer-selection-actions button[hidden] { display: none; }
.designer-selection-actions .designer-icon-button { border: 0; background: transparent; color: #fff; padding: 2px 4px; line-height: 0; }
.designer-selection-actions .designer-icon-button:hover { background: rgb(255 255 255 / .2); }
.designer-selection-actions .designer-icon { width: 14px; height: 14px; }
/* Symbol-only buttons in the panel */
.designer-icon-button { display: inline-flex; align-items: center; justify-content: center; padding: 3px 6px !important; line-height: 0; }
.designer-icon-button.danger { color: var(--s-error, #b3261e); }
.designer-selection-actions .designer-icon-button.danger { color: #fff; }
.designer-tools .designer-plus:hover { transform: scale(1.15); }
/* Palette: popover at the place of insertion */
.designer-insert {
  position: fixed; z-index: 1000; width: min(22rem, calc(100vw - 16px)); max-height: min(26rem, 70vh); overflow: auto;
  box-sizing: border-box; padding: 8px 10px; border-radius: 6px;
  border: 1px solid var(--vscode-widget-border, var(--s-border, #d0d5dd));
  background: var(--vscode-editorWidget-background, var(--s-surface, #fff)); color: var(--s-fg, inherit);
  box-shadow: 0 6px 24px rgb(0 0 0 / .22);
}
.designer-insert[hidden] { display: none; }
.designer-insert header { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
.designer-insert h3 { margin: 0; font-size: 1em; }
.designer-insert-switch { font-size: .9em; padding: 1px 6px; }
.designer-insert-switch[hidden] { display: none; }
.designer-status { margin: 0; padding: 6px 12px; font-size: .92em; color: var(--s-muted, #5b6475); border-bottom: 1px solid var(--s-border, #d0d5dd); }
.designer-status:empty { display: none; }
/* Libraries in the item's properties */
.designer-libraries { padding: 8px 12px 16px; border-top: 1px solid var(--s-border, #d5dae3); }
.designer-libraries[hidden] { display: none; }
.designer-libraries > h4 { margin: 0 0 8px; }
.designer-library { margin-bottom: 10px; }
.designer-library header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.designer-library h5 { margin: 0; font-size: 1em; font-family: var(--vscode-editor-font-family, ui-monospace, monospace); }
.designer-library > .designer-muted { margin: 0 0 2px; font-size: .9em; }
.designer-library-contents summary { cursor: pointer; font-size: .9em; color: var(--s-muted, #5b6475); }
.designer-note { margin: 0 0 4px; font-size: .9em; }
.designer-library-entry { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; column-gap: 6px; align-items: start; padding: 2px 0 2px 4px; }
.designer-library-entry .designer-palette-summary { grid-column: 2 / 4; }
.designer-palette input[type="search"] {
  width: 100%; box-sizing: border-box; font: inherit; padding: 3px 6px; margin-bottom: 6px;
  color: var(--vscode-input-foreground, inherit); background: var(--vscode-input-background, #fff);
  border: 1px solid var(--vscode-input-border, var(--s-border, #d0d5dd)); border-radius: 3px;
}
.designer-palette-group summary { cursor: pointer; font-weight: 600; padding: 2px 0; }
.designer-palette-items { display: grid; gap: 3px; padding: 4px 0 6px; }
.designer-palette-entry {
  display: grid; grid-template-columns: 18px minmax(0, 1fr) auto; column-gap: 6px; align-items: start; text-align: left; min-width: 0;
  font: inherit; padding: 4px 7px; border-radius: 4px; cursor: pointer;
  border: 1px solid var(--s-border, #d0d5dd); background: var(--vscode-button-secondaryBackground, #f4f6f9); color: inherit;
}
.designer-palette-entry:hover, .designer-palette-entry:focus-visible { border-color: var(--s-accent, #1f5fbf); }
.designer-palette-entry .designer-icon { grid-row: span 2; margin-top: 1px; }
.designer-palette-name { font: 600 12px/1.3 var(--vscode-editor-font-family, ui-monospace, monospace); }
.designer-palette-summary { grid-column: 2 / 4; font-size: .9em; color: var(--s-muted, #5b6475); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.designer-palette-use { grid-column: 3; grid-row: 1; font-size: .8em; color: var(--s-muted, #5b6475); white-space: nowrap; }
.designer-icon { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; }
.designer-icon .fill { fill: currentColor; stroke: none; }
.designer-badge {
  position: absolute; min-width: 18px; height: 18px; border-radius: 9px; padding: 0 4px; box-sizing: border-box;
  font: 600 11px/18px var(--vscode-font-family, system-ui, sans-serif); text-align: center; color: #fff;
}
.designer-badge.error { background: var(--s-error, #b3261e); }
.designer-badge.warning { background: #b26a00; }

.designer-path {
  display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 6px 12px;
  border-bottom: 1px solid var(--s-border, #d0d5dd); font-size: .92em;
}
.designer-path button { border: none; background: none; padding: 1px 4px; margin: 0; color: var(--s-accent, #1f5fbf); cursor: pointer; border-radius: 3px; }
.designer-path button:hover { text-decoration: underline; }
.designer-path button[aria-current="true"] { color: inherit; font-weight: 600; cursor: default; text-decoration: none; }
.designer-path-sep { color: var(--s-muted, #5b6475); }
.designer-properties { padding: 8px 12px 16px; }
.designer-properties header { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.designer-properties h3 { margin: 0; font-size: 1.1em; }
.designer-actions { display: flex; gap: 6px; }
.designer-actions .danger { color: var(--s-error, #b3261e); }
.designer-doc, .designer-muted, .designer-help { color: var(--s-muted, #5b6475); }
.designer-doc { margin: 0 0 10px; }
.designer-reference { margin: -6px 0 8px; font-size: .92em; }
.designer-reference a { color: var(--vscode-textLink-foreground, var(--s-accent, #1f5fbf)); }
.designer-help { font-size: .92em; margin-top: 2px; }
.designer-doc p, .designer-help p { margin: 0 0 4px; }
.designer-doc ul, .designer-help ul { margin: 0 0 4px; padding-left: 1.2em; }
.designer-doc code, .designer-help code { font-family: var(--vscode-editor-font-family, ui-monospace, monospace); font-size: .95em; }
.designer-field { margin-bottom: 12px; }
.designer-meta { border-top: 1px solid var(--s-border, #d5dae3); margin-top: 14px; padding-top: 8px; }
.designer-meta h4 { margin: 0 0 8px; }
.designer-meta fieldset { border: 1px solid var(--s-border, #d5dae3); border-radius: 4px; margin: 0 0 10px; padding: 6px 10px 0; }
.designer-meta legend { display: flex; gap: 8px; align-items: baseline; font-weight: 600; padding: 0 4px; }
.designer-field > label { display: flex; gap: 6px; align-items: baseline; font-weight: 600; margin-bottom: 3px; }
.designer-type { margin-left: auto; font-weight: normal; color: var(--s-muted, #5b6475); font-family: var(--vscode-editor-font-family, ui-monospace, monospace); font-size: .9em; }
.designer-required { color: var(--s-error, #b3261e); }
.designer-field input, .designer-field select, .designer-field textarea {
  width: 100%; box-sizing: border-box; font: inherit; padding: 3px 6px;
  color: var(--vscode-input-foreground, inherit); background: var(--vscode-input-background, #fff);
  border: 1px solid var(--vscode-input-border, var(--s-border, #d0d5dd)); border-radius: 3px;
}
.designer-field input:focus, .designer-field select:focus, .designer-field textarea:focus { outline: 1px solid var(--s-accent, #1f5fbf); outline-offset: -1px; }
.designer-expression { font-family: var(--vscode-editor-font-family, ui-monospace, monospace) !important; }
.designer-list { display: flex; flex-direction: column; gap: 4px; }
.designer-list-row { display: flex; gap: 4px; }
.designer-list-row button { flex: none; padding: 0 6px; }
.designer-add { align-self: flex-start; }
.designer-interval { display: flex; gap: 6px; align-items: center; }
.designer-error { color: var(--s-error, #b3261e); font-size: .92em; }
.designer-error:empty { display: none; }
.designer-diagnostics { margin: 0 0 10px; padding-left: 1.2em; }
/* Coding of a response */
.designer-coding { border-top: 1px solid var(--s-border, #d5dae3); margin-top: 14px; padding-top: 8px; }
.designer-coding > header { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.designer-coding h4 { margin: 0; }
.designer-coding-title { display: flex; gap: 6px; align-items: center; }
.designer-coding-title .designer-icon-button { border: 0; background: none; padding: 2px 4px !important; }
.designer-segmented { display: flex; }
.designer-segmented button { border-radius: 0; }
.designer-segmented button:first-child { border-radius: 4px 0 0 4px; }
.designer-segmented button:last-child { border-radius: 0 4px 4px 0; border-left: none; }
.designer-segmented button[aria-pressed="true"] { background: var(--vscode-button-background, #1f5fbf); color: var(--vscode-button-foreground, #fff); box-shadow: none; }
.designer-suggestions { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.designer-code-case { border: 1px solid var(--s-border, #d5dae3); border-radius: 4px; margin: 0 0 10px; padding: 6px 10px 0; }
.designer-code-case legend { display: flex; gap: 8px; align-items: center; font-weight: 600; padding: 0 4px; }
.designer-code-case legend .designer-actions button { padding: 0 6px; }
.designer-code-head { display: grid; grid-template-columns: 4.5rem minmax(0, 1fr) 4.5rem; gap: 6px; }
.designer-code-head .designer-type { display: none; }
.designer-options { display: flex; flex-direction: column; gap: 2px; }
.designer-options label { display: flex; gap: 4px; align-items: baseline; font-weight: normal; }
.designer-options input { width: auto !important; }
.designer-as-expression, .designer-practice { margin: 4px 0 8px; }
.designer-as-expression summary, .designer-practice summary { cursor: pointer; color: var(--s-muted, #5b6475); font-size: .92em; }
.designer-practice { margin-top: 10px; }
.designer-practice[open] > summary { margin-bottom: 6px; }
.designer-code { margin: 0; padding: 4px 6px; overflow-x: auto; white-space: pre-wrap; background: var(--vscode-textCodeBlock-background, #f4f6f9); border-radius: 3px; }
.designer-diagnostics .error { color: var(--s-error, #b3261e); }
.designer-diagnostics .warning { color: #b26a00; }
`;
