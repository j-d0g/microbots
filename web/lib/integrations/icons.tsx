"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Resolves a toolkit slug to a brand asset path under /public/integrations.
 * Returns null for slugs we don't have an asset for, so the caller can
 * render a fallback chip.
 */
const ICON_SOURCES: Record<string, string> = {
  slack: "/integrations/slack.png",
  gmail: "/integrations/gmail.png",
  notion: "/integrations/notion.png",
  github: "/integrations/github.svg",
  linear: "/integrations/linear.svg",
  perplexityai: "/integrations/perplexity.svg",
  perplexity: "/integrations/perplexity.svg",
};

function FallbackChip({ slug, size }: { slug: string; size: number }) {
  const letter = (slug || "?").charAt(0).toUpperCase();
  return (
    <div
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded",
        "bg-paper-2 text-ink-60 font-mono font-semibold",
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.5)),
      }}
    >
      {letter}
    </div>
  );
}

export function ToolkitIcon({
  slug,
  size = 32,
  className,
}: {
  slug: string;
  size?: number;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);
  const src = ICON_SOURCES[slug];

  if (!src || errored) {
    return <FallbackChip slug={slug} size={size} />;
  }

  return (
    <Image
      src={src}
      alt={slug}
      width={size}
      height={size}
      onError={() => setErrored(true)}
      className={cn("shrink-0 object-contain", className)}
      unoptimized
    />
  );
}
