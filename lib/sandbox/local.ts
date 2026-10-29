import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { Sandbox } from "@/lib/sandbox/types";

const CAP = 20_000;
const cap = (s: string) => (s.length > CAP ? s.slice(0, CAP) + `\n… truncated (${s.length} chars)` : s);

export function expandHome(p: string): string {
  return p.startsWith("~") ? join(homedir(), p.slice(1)) : p;
}

export class LocalSandbox implements Sandbox {
  constructor(private baseDir: string) {
    mkdirSync(baseDir, { recursive: true });
  }

  runCommand(command: string, opts?: { cwd?: string; timeoutMs?: number }): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const cwd = opts?.cwd ? expandHome(opts.cwd) : this.baseDir;
    mkdirSync(cwd, { recursive: true });
    const timeoutMs = opts?.timeoutMs ?? 60_000;
    return new Promise((res) => {
      const child = spawn("sh", ["-lc", command], { cwd });
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        stderr += `\ncommand timed out after ${Math.round(timeoutMs / 1000)}s`;
      }, timeoutMs);
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", (e) => {
        clearTimeout(timer);
        res({ exitCode: 127, stdout: cap(stdout), stderr: cap(stderr + String(e)) });
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        res({ exitCode: code ?? 1, stdout: cap(stdout), stderr: cap(stderr) });
      });
    });
  }

  readFile(path: string): Promise<string> {
    return Promise.resolve(cap(readFileSync(resolve(expandHome(path)), "utf8")));
  }

  writeFile(path: string, content: string): Promise<void> {
    writeFileSync(resolve(expandHome(path)), content);
    return Promise.resolve();
  }
}
