import { describe, expect, it } from "vitest";
import { activityFlagId, flagId, gratitudeId, legacyGratitudeId, settingId } from "@/lib/ids";
import { defaultFlagRows } from "@/services/flags/defaults";
import { gratitudeKeyOf, remapSnapshot, type Row, type Snapshot } from "../../scripts/stage-copy/remap";

/** PROD → STAGE copy: the rows change owner, and ids derived from the owner follow it. */

const PROD = "4448a448-0000-70b4-0000-00b1d366d3ea";
const STAGE = "7a1b2c3d-0000-70aa-0000-1234567890ab";
const WINDOW = new Date(2026, 10, 19, 20, 0); // local 20:00, as autoCreate makes it
const LEGACY = new Date(2026, 10, 10, 20, 0);

function prodSnapshot(): Snapshot {
  const flags = defaultFlagRows(PROD).map((f) => ({ ...f, owner: PROD }) as unknown as Row);
  const personal = flagId(PROD, "personal");
  const custom = { id: "custom-flag", name: "garden", parentId: personal, owner: PROD } as Row;
  const auto = gratitudeId(PROD, WINDOW);
  const legacy = legacyGratitudeId(PROD, LEGACY);
  const after = (d: Date, min: number) => new Date(d.getTime() + min * 60_000).toISOString();
  const activities = [
    { id: auto, activityType: "GRATITUDE", createdAt: after(WINDOW, 7), owner: PROD },
    { id: legacy, activityType: "GRATITUDE", createdAt: after(LEGACY, 90), owner: PROD },
    { id: "imported-from-bacuy-x", activityType: "GRATITUDE", createdAt: after(WINDOW, 0), owner: PROD },
    { id: "typed-line", activityType: "ACTION", createdAt: after(WINDOW, 0), owner: PROD },
  ] as Row[];
  return {
    Flag: [...flags, custom],
    Activity: activities,
    ActivityFlag: [
      { id: activityFlagId(auto, personal), activityId: auto, flagId: personal, owner: PROD },
      { id: activityFlagId("typed-line", "custom-flag"), activityId: "typed-line", flagId: "custom-flag", owner: PROD },
      { id: "odd-link", activityId: "typed-line", flagId: personal, owner: PROD },
    ] as Row[],
    Feedback: [{ id: "fb", activityId: auto, rating: 5, owner: PROD }] as Row[],
    Setting: [{ id: settingId(PROD, "hideTime"), key: "hideTime", value: "06:30", owner: PROD }] as Row[],
  };
}

describe("PROD → STAGE copy", () => {
  it("finds the window a gratitude id was made from (both id formats), and nothing for other ids", () => {
    expect(gratitudeKeyOf(gratitudeId(PROD, WINDOW), PROD, new Date(WINDOW.getTime() + 60_000).toISOString())).toBe(
      "local:2026-11-19T20:00",
    );
    expect(gratitudeKeyOf(legacyGratitudeId(PROD, LEGACY), PROD, LEGACY.toISOString())).toBe(LEGACY.toISOString());
    expect(gratitudeKeyOf("random-id", PROD, WINDOW.toISOString())).toBeNull();
    expect(gratitudeKeyOf(gratitudeId(PROD, WINDOW), PROD, "")).toBeNull();
  });

  it("system flags get the STAGE account's ids, so STAGE does not seed them again", () => {
    const { snapshot, counts } = remapSnapshot(prodSnapshot(), PROD, STAGE);
    const stageDefaults = defaultFlagRows(STAGE);
    for (const d of stageDefaults) {
      const f = snapshot.Flag.find((r) => r.id === d.id);
      expect(f).toMatchObject({ name: d.name, parentId: d.parentId, owner: STAGE });
    }
    expect(snapshot.Flag.find((r) => r.id === "custom-flag")).toMatchObject({ parentId: flagId(STAGE, "personal"), owner: STAGE });
    expect(counts.flags).toBe(10);
  });

  it("auto-created gratitude entries move to the STAGE ids (so today's is not created twice); other ids stay", () => {
    const { snapshot, counts } = remapSnapshot(prodSnapshot(), PROD, STAGE);
    const ids = snapshot.Activity.map((r) => r.id);
    expect(ids).toEqual([gratitudeId(STAGE, WINDOW), legacyGratitudeId(STAGE, LEGACY), "imported-from-bacuy-x", "typed-line"]);
    expect(snapshot.Activity.every((r) => r.owner === STAGE)).toBe(true);
    expect(counts.gratitude).toBe(2);
  });

  it("links and feedback follow the new ids; a derived link id is recomputed, any other is kept", () => {
    const { snapshot } = remapSnapshot(prodSnapshot(), PROD, STAGE);
    const auto = gratitudeId(STAGE, WINDOW);
    const personal = flagId(STAGE, "personal");
    expect(snapshot.ActivityFlag).toEqual([
      { id: activityFlagId(auto, personal), activityId: auto, flagId: personal, owner: STAGE },
      { id: activityFlagId("typed-line", "custom-flag"), activityId: "typed-line", flagId: "custom-flag", owner: STAGE },
      { id: "odd-link", activityId: "typed-line", flagId: personal, owner: STAGE },
    ]);
    expect(snapshot.Feedback).toEqual([{ id: "fb", activityId: auto, rating: 5, owner: STAGE }]);
  });

  it("settings move to the STAGE account's ids (one row per user and key)", () => {
    const { snapshot, changed } = remapSnapshot(prodSnapshot(), PROD, STAGE);
    expect(snapshot.Setting).toEqual([{ id: settingId(STAGE, "hideTime"), key: "hideTime", value: "06:30", owner: STAGE }]);
    expect(changed.get(settingId(PROD, "hideTime"))).toBe(settingId(STAGE, "hideTime"));
  });

  it("never changes the PROD rows it was given", () => {
    const src = prodSnapshot();
    const before = JSON.stringify(src);
    remapSnapshot(src, PROD, STAGE);
    expect(JSON.stringify(src)).toBe(before);
  });
});
