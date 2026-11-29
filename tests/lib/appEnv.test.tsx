import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EnvBadge, EnvStripe } from "@/components/EnvMarker";
import { appEnvFor, ENV_MARKERS } from "@/lib/appEnv";
import i18n from "@/lib/i18n";

/** PROD / STAGE / DEV (CLAUDE.md, Environments): which build is which, and its markers. */

describe("appEnvFor", () => {
  it("main is PROD, any other Amplify branch is STAGE, a local build is DEV", () => {
    expect(appEnvFor("main")).toBe("prod");
    expect(appEnvFor("stage")).toBe("stage");
    expect(appEnvFor("feature-x")).toBe("stage");
    expect(appEnvFor(undefined)).toBe("dev");
    expect(appEnvFor("")).toBe("dev");
  });

  it("VITE_APP_ENV overrides the branch (a local STAGE preview); anything else is ignored", () => {
    expect(appEnvFor(undefined, "stage")).toBe("stage");
    expect(appEnvFor("main", "dev")).toBe("dev");
    expect(appEnvFor("main", "nonsense")).toBe("prod");
  });
});

describe("markers", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("es");
  });
  afterEach(cleanup);

  it("PROD shows nothing", () => {
    expect(ENV_MARKERS.prod).toBeNull();
    render(
      <>
        <EnvStripe marker={null} />
        <EnvBadge marker={null} />
      </>,
    );
    expect(screen.queryByTestId("env-stripe")).toBeNull();
    expect(screen.queryByTestId("env-badge")).toBeNull();
  });

  it("STAGE: a stripe that takes no clicks and a pill with its name", () => {
    render(
      <>
        <EnvStripe marker={ENV_MARKERS.stage} />
        <EnvBadge marker={ENV_MARKERS.stage} />
      </>,
    );
    const stripe = screen.getByTestId("env-stripe");
    expect(stripe).toHaveAttribute("aria-hidden", "true");
    expect(stripe.className).toContain("pointer-events-none");
    expect(stripe.className).toContain("fixed");
    expect(screen.getByTestId("env-badge")).toHaveTextContent("STAGE");
  });

  it("DEV says DEV", () => {
    render(<EnvBadge marker={ENV_MARKERS.dev} />);
    expect(screen.getByTestId("env-badge")).toHaveTextContent("DEV");
  });
});
