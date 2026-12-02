import { v5 as uuidv5 } from "uuid";
import { activityFlagId, BACUYY_NS, flagId, settingId } from "../../src/lib/ids";
import { DEFAULT_FLAGS } from "../../src/services/flags/defaults";

/**
 * PROD → STAGE copy (CLAUDE.md, Environments): the pure part. Rows are owned by the user's
 * Cognito `sub`, which differs between the two environments' user pools, and some ids are
 * derived from that sub (src/lib/ids.ts): the system flags and the auto-created gratitude
 * entries, the synced settings. Copied as they are, STAGE would seed its own default flags next to them and create
 * today's gratitude entry twice. So those ids are recomputed for the STAGE sub, and every
 * reference to them (Flag.parentId, ActivityFlag.flagId / activityId / id, Feedback.activityId)
 * follows. Every other id (random v4, bacuy-x import ids) is kept as it is.
 */

export type Row = Record<string, unknown> & { id: string };

export interface Snapshot {
  Activity: Row[];
  Flag: Row[];
  ActivityFlag: Row[];
  Feedback: Row[];
  Setting: Row[];
}

export const MODELS = ["Flag", "Activity", "ActivityFlag", "Feedback", "Setting"] as const;

const pad = (n: number) => String(n).padStart(2, "0");
const localStamp = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;

/**
 * The gratitude window an entry id was made from, if it is one: ids are
 * `uuidv5("<sub>:gratitude:local:YYYY-MM-DDTHH:mm")` (or the legacy `"<sub>:gratitude:<ISO>"`).
 * Not reversible, so every minute from 3 days before the row was created to 1 day after is
 * tried (the window starts before the entry is created; local wall-clock time is within ±14 h
 * of UTC). Returns the matching key suffix, e.g. `local:2026-11-19T20:00`.
 */
export function gratitudeKeyOf(id: string, sub: string, createdAt: string): string | null {
  const anchor = Date.parse(createdAt);
  if (Number.isNaN(anchor)) return null;
  const start = Math.floor(anchor / 60_000) * 60_000 - 3 * 86_400_000;
  const end = anchor + 86_400_000;
  for (let t = start; t <= end; t += 60_000) {
    const d = new Date(t);
    // Wall-clock strings carry no zone: enumerating UTC minutes covers every local minute too.
    const local = `local:${localStamp(d)}`;
    if (uuidv5(`${sub}:gratitude:${local}`, BACUYY_NS) === id) return local;
    const legacy = d.toISOString();
    if (uuidv5(`${sub}:gratitude:${legacy}`, BACUYY_NS) === id) return legacy;
  }
  return null;
}

export interface RemapResult {
  snapshot: Snapshot;
  /** old id → new id, for the rows whose id changed. */
  changed: Map<string, string>;
  counts: { flags: number; gratitude: number; activityFlags: number };
}

/** PROD rows of one user → the same rows for that user's STAGE account. Pure. */
export function remapSnapshot(src: Snapshot, fromSub: string, toSub: string): RemapResult {
  const changed = new Map<string, string>();
  let gratitude = 0;
  let activityFlags = 0;

  // System flags: `flagId(sub, "personal")`, `flagId(sub, "income/salary")`…
  for (const f of DEFAULT_FLAGS) {
    const path = f.parent ? `${f.parent}/${f.key}` : f.key;
    changed.set(flagId(fromSub, path), flagId(toSub, path));
  }
  const flagIds = new Set(src.Flag.map((r) => r.id));
  for (const old of [...changed.keys()]) if (!flagIds.has(old)) changed.delete(old);
  const flags = changed.size;

  // Auto-created gratitude entries.
  for (const a of src.Activity) {
    if (a.activityType !== "GRATITUDE") continue;
    const key = gratitudeKeyOf(a.id, fromSub, String(a.createdAt ?? a.editedAt ?? ""));
    if (!key) continue;
    changed.set(a.id, uuidv5(`${toSub}:gratitude:${key}`, BACUYY_NS));
    gratitude++;
  }

  const map = (id: unknown) => (typeof id === "string" ? (changed.get(id) ?? id) : id);
  const withOwner = (r: Row): Row => ({ ...r, owner: toSub });

  const Flag = src.Flag.map((r) => withOwner({ ...r, id: map(r.id) as string, parentId: map(r.parentId) }));
  const Activity = src.Activity.map((r) => withOwner({ ...r, id: map(r.id) as string }));
  const ActivityFlag = src.ActivityFlag.map((r) => {
    const activityId = map(r.activityId) as string;
    const flag = map(r.flagId) as string;
    // The link id is derived from the pair (src/lib/ids.ts): recompute it when it was.
    const derived = r.id === activityFlagId(String(r.activityId), String(r.flagId));
    const id = derived ? activityFlagId(activityId, flag) : r.id;
    if (id !== r.id) {
      changed.set(r.id, id);
      activityFlags++;
    }
    return withOwner({ ...r, id, activityId, flagId: flag });
  });
  const Feedback = src.Feedback.map((r) => withOwner({ ...r, activityId: map(r.activityId) }));
  // One row per user and key: `settingId(sub, key)`.
  const Setting = src.Setting.map((r) => {
    const id = typeof r.key === "string" && r.id === settingId(fromSub, r.key) ? settingId(toSub, r.key) : r.id;
    if (id !== r.id) changed.set(r.id, id);
    return withOwner({ ...r, id });
  });

  return { snapshot: { Activity, Flag, ActivityFlag, Feedback, Setting }, changed, counts: { flags, gratitude, activityFlags } };
}
