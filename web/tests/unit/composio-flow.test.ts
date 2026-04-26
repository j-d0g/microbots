/**
 * Pure logic tests for the composio connection flow.
 *
 * Drives the agent store through the same `setConnections` calls the
 * window component uses, and asserts the derived state (active count,
 * status map, presence/absence of slugs) matches what the UI relies on.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { useAgentStore } from "../../lib/store";

type Conn = { slug: string; status: "INITIATED" | "ACTIVE" | "EXPIRED" | "FAILED" };

function activeCount(conns: Conn[]): number {
  return conns.filter((c) => c.status === "ACTIVE").length;
}

function statusMap(conns: Conn[]): Map<string, Conn["status"]> {
  const m = new Map<string, Conn["status"]>();
  for (const c of conns) m.set(c.slug, c.status);
  return m;
}

const KNOWN_ORDER = ["slack", "github", "gmail", "linear", "notion", "perplexityai"];

function orderedSlugs(slugs: string[]): string[] {
  const inOrder = KNOWN_ORDER.filter((s) => slugs.includes(s));
  const extras = slugs.filter((s) => !KNOWN_ORDER.includes(s));
  return [...inOrder, ...extras];
}

describe("composio flow — store-driven derived state", () => {
  beforeEach(() => {
    // reset connections to empty before each test
    useAgentStore.getState().setConnections([]);
  });

  it("starts with zero connections and zero active", () => {
    const conns = useAgentStore.getState().connections as Conn[];
    expect(conns).toEqual([]);
    expect(activeCount(conns)).toBe(0);
  });

  it("INITIATED does not count as active", () => {
    useAgentStore.getState().setConnections([
      { slug: "gmail", status: "INITIATED" },
    ]);
    const conns = useAgentStore.getState().connections as Conn[];
    expect(conns.length).toBe(1);
    expect(activeCount(conns)).toBe(0);
    expect(statusMap(conns).get("gmail")).toBe("INITIATED");
  });

  it("flipping INITIATED → ACTIVE updates derived count", () => {
    useAgentStore.getState().setConnections([
      { slug: "gmail", status: "INITIATED" },
    ]);
    expect(activeCount(useAgentStore.getState().connections as Conn[])).toBe(0);

    useAgentStore.getState().setConnections([
      { slug: "gmail", status: "ACTIVE" },
    ]);
    const conns = useAgentStore.getState().connections as Conn[];
    expect(activeCount(conns)).toBe(1);
    expect(statusMap(conns).get("gmail")).toBe("ACTIVE");
  });

  it("multiple connections aggregate correctly", () => {
    useAgentStore.getState().setConnections([
      { slug: "gmail", status: "ACTIVE" },
      { slug: "slack", status: "INITIATED" },
      { slug: "github", status: "ACTIVE" },
      { slug: "notion", status: "EXPIRED" },
    ]);
    const conns = useAgentStore.getState().connections as Conn[];
    expect(activeCount(conns)).toBe(2);

    const m = statusMap(conns);
    expect(m.get("gmail")).toBe("ACTIVE");
    expect(m.get("slack")).toBe("INITIATED");
    expect(m.get("github")).toBe("ACTIVE");
    expect(m.get("notion")).toBe("EXPIRED");
    expect(m.get("perplexityai")).toBeUndefined();
  });

  it("setConnections fully replaces (not merges) the list", () => {
    useAgentStore.getState().setConnections([
      { slug: "gmail", status: "ACTIVE" },
      { slug: "slack", status: "ACTIVE" },
    ]);
    expect(activeCount(useAgentStore.getState().connections as Conn[])).toBe(2);

    useAgentStore.getState().setConnections([
      { slug: "github", status: "INITIATED" },
    ]);
    const conns = useAgentStore.getState().connections as Conn[];
    expect(conns.length).toBe(1);
    expect(activeCount(conns)).toBe(0);
    expect(statusMap(conns).get("gmail")).toBeUndefined();
  });

  it("ordering helper places known slugs first in canonical order", () => {
    const got = orderedSlugs([
      "perplexityai",
      "custom_thing",
      "gmail",
      "slack",
      "another",
    ]);
    // known slugs first in canonical order, extras retain input order
    expect(got).toEqual([
      "slack",
      "gmail",
      "perplexityai",
      "custom_thing",
      "another",
    ]);
  });

  it("ordering helper handles all-known input", () => {
    const got = orderedSlugs(["notion", "gmail", "github"]);
    expect(got).toEqual(["github", "gmail", "notion"]);
  });

  it("ordering helper handles all-unknown input (preserves order)", () => {
    const got = orderedSlugs(["zeta", "alpha", "beta"]);
    expect(got).toEqual(["zeta", "alpha", "beta"]);
  });
});
