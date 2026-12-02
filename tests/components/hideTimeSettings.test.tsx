import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HideTimeSettings } from "@/components/HideTimeSettings";
import { resetAuthForTests } from "@/hooks/useAuth";
import { openLocalDb } from "@/lib/db";
import { setDbForTests } from "@/lib/db/instance";
import type { LocalDb } from "@/lib/db/types";
import { emit, resetEventsForTests } from "@/lib/events";
import i18n from "@/lib/i18n";
import { settingId } from "@/lib/ids";
import { useSettingsStore } from "@/stores/settingsStore";

/** Settings › hide time: a synced `Setting` row (key `hideTime`), 06:00 by default. */

const SUB = "sub-settings";
const ID = settingId(SUB, "hideTime");
let db: LocalDb;
let n = 0;

beforeEach(async () => {
  await i18n.changeLanguage("es");
  db = await openLocalDb(`bacuyy-hide-time-${++n}`);
  setDbForTests(db);
  resetAuthForTests({ status: "signedIn", user: { userId: SUB, username: SUB, email: "a@b.c" }, offline: false });
});

afterEach(() => {
  cleanup();
  db.close();
  setDbForTests(null);
  resetAuthForTests();
  resetEventsForTests();
});

const input = () => screen.getByTestId("settings-hide-time") as HTMLInputElement;

describe("Settings › hide time", () => {
  it("shows 06:00 by default and saves a new time as a dirty Setting row (pushed on the next sync)", async () => {
    render(<HideTimeSettings />);
    expect(input().value).toBe("06:00");
    fireEvent.change(input(), { target: { value: "07:15" } });
    await waitFor(async () => expect(await db.get("Setting", ID)).toMatchObject({ key: "hideTime", value: "07:15", dirty: 1 }));
    expect(useSettingsStore.getState().hideTime).toEqual({ hour: 7, minute: 15 });
  });

  it("refuses a time outside 03:00–12:00 and keeps the saved one", async () => {
    render(<HideTimeSettings />);
    fireEvent.change(input(), { target: { value: "01:00" } });
    expect(screen.getByText("Elige una hora entre 3:00 y 12:00.")).toBeInTheDocument();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    await new Promise((r) => setTimeout(r, 20));
    expect(await db.get("Setting", ID)).toBeUndefined();
    expect(useSettingsStore.getState().hideTime).toEqual({ hour: 6, minute: 0 });
  });

  it("a value synced from another device is loaded and shown", async () => {
    await useSettingsStore.getState().load();
    render(<HideTimeSettings />);
    await db.putFromServer("Setting", { id: ID, key: "hideTime", value: "05:30", editedAt: new Date().toISOString(), owner: SUB });
    await act(async () => {
      emit({ type: "synced", changed: true });
      await new Promise((r) => setTimeout(r, 20));
    });
    await waitFor(() => expect(input().value).toBe("05:30"));
    expect(useSettingsStore.getState().hideTime).toEqual({ hour: 5, minute: 30 });
  });
});
