import { html, nothing } from "lit";
import type { LabelPreview, LabelRequest, LabelResult } from "../api";

export interface LabelReview {
  request: LabelRequest;
  preview: LabelPreview;
  results: LabelResult[] | null;
}

const reasons = {
  unchanged: "Already named",
  unproven_identity: "Could not verify sensor identity",
  custom_name_preserved: "Kept your custom name",
};

export function labelReviewStep({request, preview, results}: LabelReview, busy: boolean, actions: {
  back(): void; review(replace: boolean): void; apply(): void;
}) {
  const failed = results?.filter(row => row.state === "failed") ?? [];
  const custom = request.replace_custom_names || preview.skipped.some(row => row.reason === "custom_name_preserved");
  return html`<section class="label-review">
    <p>Only display names change. Entity IDs, history, automation references by ID and meter firmware stay the same.</p>
    ${results ? html`<div class=${failed.length ? "error-panel" : "info-band"}
      role=${failed.length ? "alert" : "status"} tabindex="-1">
      ${results.length - failed.length} of ${results.length} names saved.
      ${failed.length ? html`<p>Could not save ${failed.map(row => row.new_name).join(", ")}.
        Review the remaining edits before trying again.</p>` : nothing}
    </div>` : nothing}
    ${!results && custom ? html`<label class="check-row">
      <input type="checkbox" ?disabled=${busy} .checked=${request.replace_custom_names}
        @change=${(e: Event) => actions.review((e.target as HTMLInputElement).checked)} />
      Include existing custom names in this review</label>` : nothing}
    ${preview.changes.length ? html`<h2>${preview.changes.length} sensor names</h2>` :
      html`<p role="status">No eligible names to change.</p>`}
    <ul class="change-list">${preview.changes.map((row, i) => html`<li>
      <strong>CT${row.channel}</strong> · ${row.old_name} → <strong>${row.new_name}</strong>
      ${row.custom_name ? " · replaces custom name" : ""}
      ${results ? results[i]?.state === "updated" ? " · Saved" : " · Failed" : ""}
      <div><code>${row.entity_id}</code></div>
    </li>`)}</ul>
    ${preview.skipped.length ? html`<h2>Unchanged</h2>
      <ul>${preview.skipped.map(row => html`<li>CT${row.channel} · ${row.metric.replaceAll("_"," ")} · ${reasons[row.reason]}
        ${row.metric === "amps" && row.reason === "custom_name_preserved"
          ? preview.channel_names.find(item => item.channel === row.channel)?.name : nothing}</li>`)}</ul>` : nothing}
    <footer class="action-footer">
      <button class="secondary" ?disabled=${busy} @click=${actions.back}>${results ? "Return to circuits" : "Back"}</button>
      ${failed.length ? html`<button class="primary" data-action="retry-labels" ?disabled=${busy}
        @click=${() => actions.review(request.replace_custom_names)}>Review remaining names</button>` :
        !results && preview.changes.length ? html`<button class="primary" data-action="apply-labels" ?disabled=${busy}
          @click=${actions.apply}>${busy ? "Working…" : "Save Home Assistant names"}</button>` : nothing}
    </footer>
  </section>`;
}
