/**
 * Unit tests for the shared <ToolkitIcon> component.
 *
 * No jsdom or @testing-library is installed in this repo; we use
 * `renderToStaticMarkup` to assert the rendered HTML directly.
 * This is enough to verify which branch of the component is taken
 * (image vs fallback chip) and the alt/letter content.
 */
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// next/image renders an <img> with extra attrs in modern Next; in
// the node test environment we mock it to a plain <img> so the markup
// is predictable.
vi.mock("next/image", () => ({
  __esModule: true,
  default: ({
    src,
    alt,
    width,
    height,
  }: {
    src: string;
    alt: string;
    width?: number;
    height?: number;
  }) =>
    React.createElement("img", {
      src,
      alt,
      width,
      height,
      "data-testid": "next-image",
    }),
}));

import { ToolkitIcon } from "../../lib/integrations/icons";

describe("ToolkitIcon", () => {
  const knownSlugs = [
    { slug: "slack", expectedSrc: "/integrations/slack.png" },
    { slug: "gmail", expectedSrc: "/integrations/gmail.png" },
    { slug: "notion", expectedSrc: "/integrations/notion.png" },
    { slug: "github", expectedSrc: "/integrations/github.svg" },
    { slug: "linear", expectedSrc: "/integrations/linear.svg" },
    { slug: "perplexityai", expectedSrc: "/integrations/perplexity.svg" },
    { slug: "perplexity", expectedSrc: "/integrations/perplexity.svg" },
  ];

  for (const { slug, expectedSrc } of knownSlugs) {
    it(`renders <img> with expected src + alt for known slug "${slug}"`, () => {
      const html = renderToStaticMarkup(
        React.createElement(ToolkitIcon, { slug, size: 24 }),
      );
      expect(html).toContain("<img");
      expect(html).toContain(`src="${expectedSrc}"`);
      expect(html).toContain(`alt="${slug}"`);
      // Should NOT render the fallback chip wrapper for known slugs
      expect(html).not.toMatch(/aria-hidden[^>]*>[A-Z]<\/div>/);
    });
  }

  it("renders the letter-chip fallback for an unknown slug", () => {
    const html = renderToStaticMarkup(
      React.createElement(ToolkitIcon, { slug: "weirdthing", size: 20 }),
    );
    // Fallback is a div w/ aria-hidden + first letter uppercase
    expect(html).toContain("aria-hidden");
    expect(html).toContain(">W</div>");
    expect(html).not.toContain("<img");
  });

  it("uses '?' when slug is empty", () => {
    const html = renderToStaticMarkup(
      React.createElement(ToolkitIcon, { slug: "", size: 16 }),
    );
    expect(html).toContain(">?</div>");
  });

  it("respects custom size in fallback", () => {
    const html = renderToStaticMarkup(
      React.createElement(ToolkitIcon, { slug: "xyz", size: 40 }),
    );
    expect(html).toMatch(/width:\s*40/);
    expect(html).toMatch(/height:\s*40/);
  });
});
