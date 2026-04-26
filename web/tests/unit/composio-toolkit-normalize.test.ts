/**
 * Regression test for the toolkit-normalizer in `lib/api/backend.ts`.
 *
 * The deployed `microbots-app` build has been observed to return only
 * `{slug, name, auth_config_id}` for `/api/composio/toolkits`, omitting
 * `auth_scheme` and `expected_input_fields`. Without normalization the
 * UI can't render Connect buttons (`OAuthButton` gates on
 * `auth_scheme === "OAUTH2"`).
 *
 * These tests pin the defensive normalization so the regression can't
 * silently return.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

import { getToolkits, listToolkits } from "../../lib/api/backend";

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});

describe("toolkit normalization", () => {
  it("defaults missing auth_scheme to OAUTH2 (matches Composio's most common scheme)", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        toolkits: [
          { slug: "gmail", name: "Gmail", auth_config_id: "ac_gmail" },
          { slug: "slack", name: "Slack", auth_config_id: "ac_slack" },
        ],
      }),
    );

    const result = await getToolkits();

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      slug: "gmail",
      name: "Gmail",
      auth_config_id: "ac_gmail",
      auth_scheme: "OAUTH2",
      expected_input_fields: [],
    });
    expect(result[1].auth_scheme).toBe("OAUTH2");
  });

  it("defaults perplexityai to API_KEY when auth_scheme is missing", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        toolkits: [
          { slug: "perplexityai", name: "Perplexity", auth_config_id: "ac_p" },
        ],
      }),
    );

    const result = await getToolkits();

    expect(result[0].auth_scheme).toBe("API_KEY");
    expect(result[0].expected_input_fields).toEqual([]);
  });

  it("preserves auth_scheme when the backend already returns it", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        toolkits: [
          {
            slug: "gmail",
            name: "Gmail",
            auth_config_id: "ac_gmail",
            auth_scheme: "OAUTH2",
            expected_input_fields: [
              {
                name: "scope",
                display_name: "Scope",
                description: "",
                type: "string",
                required: true,
              },
            ],
          },
        ],
      }),
    );

    const result = await getToolkits();

    expect(result[0].auth_scheme).toBe("OAUTH2");
    expect(result[0].expected_input_fields).toHaveLength(1);
    expect(result[0].expected_input_fields[0].name).toBe("scope");
  });

  it("filters out malformed entries that lack slug or name", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        toolkits: [
          { slug: "gmail", name: "Gmail" },
          { slug: "" }, // missing name
          { name: "Slack" }, // missing slug
          null, // entirely malformed
        ],
      }),
    );

    const result = await getToolkits();

    expect(result).toHaveLength(1);
    expect(result[0].slug).toBe("gmail");
  });

  it("returns an empty array when the response has no toolkits field", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse({}));
    expect(await getToolkits()).toEqual([]);
  });

  it("listToolkits is an alias of getToolkits and applies the same normalization", async () => {
    fetchSpy.mockResolvedValueOnce(
      jsonResponse({
        toolkits: [
          { slug: "linear", name: "Linear", auth_config_id: "ac_l" },
        ],
      }),
    );

    const result = await listToolkits();
    expect(result[0].auth_scheme).toBe("OAUTH2");
    expect(listToolkits).toBe(getToolkits);
  });
});
