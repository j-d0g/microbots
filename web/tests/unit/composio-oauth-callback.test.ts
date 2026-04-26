/**
 * Tests for the OAuth-callback page's postMessage contract.
 *
 * The callback page (web/app/oauth/return/page.tsx) exports a small
 * helper, `notifyOpener(status)`, that posts a `composio-oauth` message
 * to `window.opener`. That contract is what the ComposioConnectWindow
 * listens for, so we lock the message shape + targetOrigin behaviour.
 *
 * vitest's default environment is node (no DOM), so we stub a minimal
 * `window` global with the pieces `notifyOpener` needs:
 *   - `window.opener.postMessage`
 *   - `window.location.origin`
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock next/link before importing the page module — the page renders
// it but `notifyOpener` doesn't need it; this prevents pulling Next's
// app-router runtime into the unit-test env.
vi.mock("next/link", () => ({
  __esModule: true,
  default: () => null,
}));

const ORIGIN = "http://localhost:3000";

let postMessageSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  postMessageSpy = vi.fn();
  // Build a fake browser-ish global so `notifyOpener` can exercise its
  // happy path. We use `vi.stubGlobal` so other tests aren't affected.
  vi.stubGlobal("window", {
    opener: { postMessage: postMessageSpy },
    location: { origin: ORIGIN, href: `${ORIGIN}/oauth/return?status=success` },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    close: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("notifyOpener — composio-oauth contract", () => {
  it("posts {kind:'composio-oauth', status:'success'} to opener with the page origin", async () => {
    const { notifyOpener } = await import("../../app/oauth/return/page");

    const posted = notifyOpener("success");

    expect(posted).toBe(true);
    expect(postMessageSpy).toHaveBeenCalledOnce();
    const [payload, targetOrigin] = postMessageSpy.mock.calls[0];
    expect(payload).toEqual({ kind: "composio-oauth", status: "success" });
    expect(targetOrigin).toBe(ORIGIN);
  });

  it("forwards status='error' faithfully", async () => {
    const { notifyOpener } = await import("../../app/oauth/return/page");

    notifyOpener("error");

    expect(postMessageSpy).toHaveBeenCalledOnce();
    expect(postMessageSpy.mock.calls[0][0]).toEqual({
      kind: "composio-oauth",
      status: "error",
    });
  });

  it("falls back to status='unknown' when status is null", async () => {
    const { notifyOpener } = await import("../../app/oauth/return/page");

    notifyOpener(null);

    expect(postMessageSpy.mock.calls[0][0]).toEqual({
      kind: "composio-oauth",
      status: "unknown",
    });
  });

  it("returns false and skips postMessage when window.opener is missing", async () => {
    vi.stubGlobal("window", {
      opener: null,
      location: { origin: ORIGIN, href: `${ORIGIN}/oauth/return` },
    });
    const { notifyOpener } = await import("../../app/oauth/return/page");

    const posted = notifyOpener("success");

    expect(posted).toBe(false);
    expect(postMessageSpy).not.toHaveBeenCalled();
  });

  it("swallows postMessage exceptions and still returns true", async () => {
    const throwingPost = vi.fn(() => {
      throw new Error("boom");
    });
    vi.stubGlobal("window", {
      opener: { postMessage: throwingPost },
      location: { origin: ORIGIN, href: `${ORIGIN}/oauth/return` },
    });
    const { notifyOpener } = await import("../../app/oauth/return/page");

    expect(() => notifyOpener("success")).not.toThrow();
    expect(throwingPost).toHaveBeenCalledOnce();
  });
});
