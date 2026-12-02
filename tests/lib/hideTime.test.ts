import { describe, expect, it } from "vitest";
import { DEFAULT_HIDE_TIME, formatHideTime, hideTimeOf, parseHideTime } from "@/services/settings/hideTime";

describe("hide time (Settings, synced)", () => {
  it("defaults to 06:00", () => {
    expect(DEFAULT_HIDE_TIME).toEqual({ hour: 6, minute: 0 });
    expect(hideTimeOf(null)).toEqual(DEFAULT_HIDE_TIME);
    expect(hideTimeOf(undefined)).toEqual(DEFAULT_HIDE_TIME);
  });

  it("reads and writes HH:mm", () => {
    expect(parseHideTime("06:30")).toEqual({ hour: 6, minute: 30 });
    expect(parseHideTime("7:05")).toEqual({ hour: 7, minute: 5 });
    expect(formatHideTime({ hour: 7, minute: 5 })).toBe("07:05");
  });

  it("only accepts 03:00–12:00 (the app's day starts at 03:00); anything else falls back to the default", () => {
    expect(parseHideTime("03:00")).toEqual({ hour: 3, minute: 0 });
    expect(parseHideTime("12:00")).toEqual({ hour: 12, minute: 0 });
    for (const bad of ["02:59", "12:01", "23:00", "24:00", "6", "", "aa:bb", "06:60"]) expect(parseHideTime(bad)).toBeNull();
    expect(hideTimeOf("02:00")).toEqual(DEFAULT_HIDE_TIME);
  });
});
