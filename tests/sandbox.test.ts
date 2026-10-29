import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LocalSandbox } from "@/lib/sandbox/local";

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("LocalSandbox", () => {
  it("runs a command and captures stdout", async () => {
    dir = mkdtempSync(join(tmpdir(), "sb-"));
    const sb = new LocalSandbox(dir);
    const r = await sb.runCommand("echo hello && pwd");
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain("hello");
    expect(r.stdout).toContain(dir);
  });

  it("captures non-zero exit and stderr", async () => {
    dir = mkdtempSync(join(tmpdir(), "sb-"));
    const sb = new LocalSandbox(dir);
    const r = await sb.runCommand("echo oops >&2; exit 3");
    expect(r.exitCode).toBe(3);
    expect(r.stderr).toContain("oops");
  });

  it("kills on timeout", async () => {
    dir = mkdtempSync(join(tmpdir(), "sb-"));
    const sb = new LocalSandbox(dir);
    const r = await sb.runCommand("sleep 5", { timeoutMs: 500 });
    expect(r.exitCode).not.toBe(0);
    expect(r.stderr).toContain("timed out");
  });
});
