import { HelperApi, validateDraftConfiguration } from "./api";
import type { MeterConfiguration, MeterConfigurationRequest } from "./types";

export type LabelChange = { channel: number; name: string };
export interface DraftRecord {
  source: string;
  meter: MeterConfigurationRequest | null;
  labels: LabelChange[];
}

export function draftKey(user: string | undefined, entry: string | undefined, meter: string | null): string | null {
  return user && entry && meter ? "csemh:draft:1:" + JSON.stringify([user, entry, meter]) : null;
}

// Persist editable values only. Rebuild the review and require fresh confirmations on reload.
export function writeDraft(key: string | null, draft: DraftRecord | null): boolean {
  if (!key) return false;
  try {
    if (!draft || (!draft.meter && !draft.labels.length)) {
      sessionStorage.removeItem(key);
    } else {
      const json = JSON.stringify(draft, (field, value) =>
        field.endsWith("_acknowledged") || field === "totals_change_intent" ? undefined : value);
      sessionStorage.setItem(key, json);
    }
    return true;
  } catch {
    return false;
  }
}

// Keep old-source records display-only. Their CTs, references and total IDs may
// no longer exist, so they must never be used as a request for the current plan.
export interface PreviousDraft {
  readonly labels: LabelChange[];
  readonly previous: {
    name: string;
    channels: Array<{ channel: number; name: string; role: string; model_id: string }>;
    details: string;
  } | null;
}

export function quarantineDraft({meter, labels}: DraftRecord): PreviousDraft | null {
  if (!meter) return {labels, previous: null};
  if (typeof meter.meter?.friendly_name !== "string" || !Array.isArray(meter.channels)
    || meter.channels.length < 6 || meter.channels.length > 42 || meter.channels.length % 6 !== 0
    || meter.channels.some((ct, index) => ct?.channel !== index + 1 || typeof ct.name !== "string"
      || typeof ct.role !== "string" || typeof ct.model_id !== "string")) return null;
  return {labels, previous: {
    name: meter.meter.friendly_name,
    channels: meter.channels.map(({channel, name, role, model_id}) => ({channel, name, role, model_id})),
    details: JSON.stringify(meter, null, 2),
  }};
}

export function readDraft(key: string | null, source: MeterConfiguration): DraftRecord | PreviousDraft | null {
  if (!key) return null;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || raw.length > 256_000) return null;
    const item = JSON.parse(raw) as DraftRecord;
    HelperApi.assertPublicPayload(item);
    if (!/^[a-f0-9]{64}$/.test(item.source) || !Array.isArray(item.labels) ||
        item.labels.length > 42 || item.labels.some(({channel,name}) =>
          !Number.isInteger(channel) || channel < 1 || channel > 42 || typeof name !== "string") ||
        new Set(item.labels.map(x => x.channel)).size !== item.labels.length) return null;
    if (item.source !== source.source_sha256) return quarantineDraft(item);
    if (item.labels.some(item => item.channel > source.topology.ct_count)) return null;
    if (item.meter) {
      try {
        const base = source.configuration;
        const meter = {
          ...item.meter,
          channels: item.meter.channels.map((ct,i) => {
            const saved = base.channels[i];
            const unchanged = saved && ct.model_id === saved.model_id && ct.custom_gain_ct === saved.custom_gain_ct
              && ct.reporting_multiplier === saved.reporting_multiplier;
            return { ...ct, burden_output_acknowledged: Boolean(unchanged && saved.burden_output_acknowledged) };
          }),
          multi_reference_preparation_acknowledged: false,
          totals_change_intent: { adopt_managed_totals: false, legacy_parent_decisions: [] },
        };
        item.meter = validateDraftConfiguration(source, meter);
      } catch {
        // An incompatible meter edit must not erase independent HA label edits.
        if (!item.labels.length) return null;
        item.meter = null;
      }
    }
    return item;
  } catch {
    // Corrupt, incompatible or blocked storage must never prevent opening the meter.
    return null;
  }
}
