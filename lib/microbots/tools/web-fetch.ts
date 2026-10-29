import { z } from "zod";

export const webFetchInput = z.object({ url: z.string().url() });

const CAP = 20_000;

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function webFetchStep(url: string) {
  "use step";
  const res = await fetch(url, { headers: { "user-agent": "microbots/2.0" } });
  const text = await res.text();
  const body = stripHtml(text);
  return { status: res.status, text: body.length > CAP ? body.slice(0, CAP) : body };
}

export function webFetchTool() {
  return {
    description: "Fetch a URL and return its text content (HTML stripped).",
    inputSchema: webFetchInput,
    execute: async (input: z.infer<typeof webFetchInput>) => webFetchStep(input.url),
  };
}
