import { css } from "lit";

export const editorStyles = css`
  main:has(.compact-editor) h1 { margin: 0 0 6px; }
  main:has(.compact-editor) .selected-meter { margin: 0 0 10px; background: none; padding: 0; border: 0; }
  .compact-editor .name-mode { grid-template-columns: repeat(2, minmax(0, 1fr)); margin: 0; max-width: 580px; }
  .compact-editor .name-mode legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .compact-editor .name-mode label { cursor: pointer; min-height: 44px; font-weight: 500; line-height: 1.25; border: 1px solid var(--border); background: var(--surface); border-radius: var(--radius-small); padding: 0 8px; }
  .compact-editor .name-mode label:has(:checked) { border-color: var(--accent); color: var(--accent); }
  .editor-guides { display: flex; flex-wrap: wrap; gap: 8px; }
  .editor-guides details { margin: 0; flex: 1; min-width: 120px; }
  .editor-guides details[open] { flex: 1 0 100%; }
  .editor-guides summary { padding: 4px 10px; font-size: 13px; }
  .compact-editor .graph-status { min-height: 0; }
  .compact-editor .circuit-summary input:not([type=checkbox]), .editor-toolbar input { padding: 6px 9px; border: 1px solid var(--border); }
  .compact-editor .circuit-summary { padding: 5px 8px; }
  .compact-editor .ct-select { min-height: 44px; cursor: pointer; }
  .compact-editor .circuit-summary button { min-height: 44px; }
  .compact-editor .editor-toolbar label { max-width: 420px; }
  .editor-toolbar .discard-edits:disabled { display: none; }
  .compact-editor #board-panel { scroll-margin-bottom: 145px; }
  .compact-editor :is(input,select,button) { scroll-margin-block: 50px 140px; }
  @media(max-width: 720px) {
    main:has(.compact-editor) { padding-inline: 10px; padding-bottom: 166px; }
    main:has(.compact-editor) h1 { font-size: 20px; }
    main:has(.compact-editor) .selected-meter { font-size: 12px; }
    .compact-editor .name-mode, .compact-editor .board-tabs { font-size: 13px; }
    .compact-editor .board-tabs { gap: 6px; }
    .compact-editor .board-tabs button { padding: 5px 10px; }
    .compact-editor .editor-toolbar { flex-wrap: wrap; gap: 5px; }
    .compact-editor .editor-counts { display: none; }
    .compact-editor .editor-toolbar label { min-width: 120px; }
    .compact-editor .editor-toolbar button { font-size: 13px; padding: 6px 8px; }
    .compact-editor .circuit-summary { padding: 4px; column-gap: 4px; grid-template-columns: 52px minmax(0, 1fr) 44px 52px; }
    .compact-editor .circuit-summary small { font-size: 11px; line-height: 1.35; }
    .compact-editor .action-footer.offset-footer { position: fixed; inset: auto 0 0; width: auto; padding: 8px 10px; gap: 6px; display: flex; flex-wrap: wrap; align-items: center; }
    .compact-editor .action-footer.offset-footer button { font-size: 13px; padding: 6px; }
    .compact-editor .action-footer.offset-footer .primary { flex: 1; min-width: 100px; }
    .compact-editor .action-footer.offset-footer [data-action=skip-circuit-changes] { order: 5; width: 100%; min-height: 38px; }
    .compact-editor .editor-validation { line-height: 1.3; }
  }
  .compact-editor .ct-field-error {
    color: var(--error-color, #b3261e);
  }
  .compact-editor .ct-name-summary {
    grid-template-columns: 48px minmax(0, 1fr) 44px;
  }
  .compact-editor .action-footer.offset-footer .editor-validation {
    grid-column: 1 / -1;
  }
  .compact-editor > [data-ct-blocked-reason] {
    display: none;
  }
  .compact-editor .editor-safety summary {
    color: var(--warning-color, #a04409);
    font-size: 12px;
  }

  .physical-ct-ports {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    max-width: 240px;
    margin: 8px auto;
    padding: 10px;
    border: 2px solid var(--divider-color, #aaa);
    border-radius: 8px;
  }
  .total-goals {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .compact-editor .ct-board-map p {
    font-size: 12px;
  }

  .compact-editor [hidden] {
    display: none !important;
  }
  .editor-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    margin: 8px 0;
  }
  .editor-toolbar label {
    flex: 1;
    min-width: 160px;
  }
  .editor-toolbar input {
    width: 100%;
    box-sizing: border-box;
  }
  .editor-toolbar > span {
    font-size: 12px;
  }
  .editor-toolbar details {
    flex-basis: 100%;
  }
  .editor-toolbar form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .compact-editor .ct-header {
    display: none;
  }
  .compact-editor .ct-row {
    grid-template-columns: max-content max-content minmax(0, 1fr) minmax(0, 1.5fr) minmax(0, 1fr);
  }
  .compact-editor .ct-row .mobile-label { display: block; color: var(--muted); font-size: 12px; font-weight: 700; }
  .compact-editor .ct-index, .compact-editor .ct-row > .check-row { align-self: center; }
  @media (max-width: 720px) {
    .compact-editor .ct-row { grid-template-columns: max-content minmax(0, 1fr); }
    .compact-editor .ct-row > :nth-child(n+3) { grid-column: 1 / -1; }
  }
  .compact-editor .ct-window {
    max-height: none;
    overflow: visible;
  }
  .circuit-summary {
    display: grid;
    grid-template-columns: 62px minmax(0, 1fr) 44px 52px;
    align-items: center;
    gap: 6px;
    padding: 7px 0;
    border-bottom: 1px solid var(--divider-color, #ddd);
  }
  .circuit-summary label {
    min-width: 0;
  }
  .circuit-summary input:not([type="checkbox"]) {
    box-sizing: border-box;
    width: 100%;
    min-height: 36px;
  }
  .circuit-summary small {
    display: block;
    font-size: 12px;
    color: var(--secondary-text-color, #666);
    line-height: 1.4;
  }
  .circuit-summary button {
    min-width: 0;
    padding: 3px;
    font-size: 12px;
    min-height: 36px;
  }
  .ct-select {
    display: flex;
    gap: 3px;
    align-items: center;
    font-size: 12px;
  }
  .editor-totals-summary {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    padding: 10px 0;
  }
  .editor-totals-summary span {
    flex: 1 1 180px;
    font-size: 13px;
  }
  .editor-validation {
    flex-basis: 100%;
    font-size: 13px;
  }
  .compact-editor .action-footer {
    position: fixed;
    bottom: 0;
    background: var(--surface, var(--card-background-color, white));
    z-index: 3;
    padding: 10px 32px;
  }
  main:has(.compact-editor) { padding-bottom: 175px; }
  .compact-editor .board-tabs {
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .compact-editor .board-tabs button {
    flex-shrink: 0;
  }
  .totals-validation {
    grid-column: 1 / -1;
    flex-basis: 100%;
  }
  .totals-screen .action-footer {
    flex-wrap: wrap;
    gap: 8px;
  }
  @media (max-width: 600px) {
    .compact-editor .action-footer.offset-footer {
      grid-template-columns: 1fr auto;
    }
    .compact-editor .action-footer button {
      min-width: 0;
      padding-inline: 8px;
    }
    .compact-editor .info-band,
    .compact-editor .warning-band {
      font-size: 12px;
      padding: 6px 8px;
      margin: 6px 0;
    }
    .compact-editor .ct-table {
      min-width: 0;
    }
    .circuit-expanded {
      padding: 8px;
      background: var(--secondary-background-color, #f5f5f5);
    }
  }
`;
