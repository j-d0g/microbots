"""Migrate the local SurrealDB so my curated data is API-compliant.

Run order matters:

    1. Delete e2e test pollution (rows whose id/name/content carry test markers).
    2. Backfill required fields on my older memory rows (confidence,
       memory_type, tags, updated_at) so main's API ordering works.
    3. Create the real user_profile:default row.
    4. Seed `integration` rows for the 5 toolkits we actually use.

Idempotent. Re-runnable. Use --dry to preview.

    cd knowledge_graph && uv run python -m candidates.migrate --dry
    cd knowledge_graph && uv run python -m candidates.migrate
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os

from surrealdb import AsyncSurreal

log = logging.getLogger("candidates.migrate")
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


# Test-pollution criteria. Any row matching ANY of these is e2e residue.
POLLUTION_RULES: list[tuple[str, str]] = [
    ("memory",       "string::contains(<string>id, 'test_e2e') OR source = 'test_suite' OR string::starts_with(content, 'test_e2e_') OR string::starts_with(content, 'E2E test memory') OR string::starts_with(content, 'e2e-')"),
    ("chat",         "string::contains(<string>id, 'test_e2e') OR string::starts_with(content, 'test_e2e_')"),
    ("entity",       "string::contains(<string>id, 'test_e2e') OR string::starts_with(name, 'test_e2e')"),
    ("skill",        "string::contains(<string>id, 'test_e2e') OR string::starts_with(name, 'test_e2e')"),
    ("workflow",     "string::contains(<string>id, 'test_e2e') OR string::starts_with(name, 'test_e2e')"),
    ("user_profile", "string::contains(<string>name, 'test_e2e')"),
]


async def cleanup_pollution(db: AsyncSurreal, dry: bool) -> dict[str, int]:
    counts: dict[str, int] = {}
    for table, where in POLLUTION_RULES:
        # Count first
        rows = await db.query(f"SELECT count() AS n FROM {table} WHERE {where} GROUP ALL;")
        n = rows[0]["n"] if rows else 0
        counts[table] = n
        if n and not dry:
            await db.query(f"DELETE {table} WHERE {where};")
    return counts


async def backfill_memories(db: AsyncSurreal, dry: bool) -> int:
    """My older enrichment memories lack confidence/memory_type/tags. Backfill."""
    rows = await db.query(
        "SELECT id FROM memory WHERE source = 'enrichment' AND (confidence IS NONE OR memory_type IS NONE);"
    )
    n = len(rows or [])
    if n and not dry:
        await db.query("""
            UPDATE memory SET
                confidence = 0.7,
                memory_type = 'observation',
                tags = (tags ?? []) + ['ingested','curated'],
                updated_at = (updated_at ?? created_at)
            WHERE source = 'enrichment' AND (confidence IS NONE OR memory_type IS NONE);
        """)
    return n


async def ensure_user_profile(db: AsyncSurreal, dry: bool) -> bool:
    """Create or repair the singleton user_profile:default with real values."""
    if dry:
        return True
    # Replace whatever's there with the real one
    await db.query("DELETE user_profile:default;")
    await db.query("""
        CREATE user_profile:default CONTENT {
            name: 'Jordan Tran',
            role: 'Founder / Builder — Agemo',
            goals: [
                'Ship microbots agent-memory graph for the Luma hackathon',
                'Demo cross-tool automation candidates from real Slack/Gmail/GitHub/Notion/Linear activity',
                'Win sponsor prizes and validate the memory-graph thesis'
            ],
            preferences: {
                terse_responses: true,
                always_close_with_tldr: true,
                primary_workspace: 'agemo',
                hackathon: 'To The Americas! by Unicorn Mafia (Luma)'
            },
            context_window: 200000
        };
    """)
    return True


async def seed_integrations(db: AsyncSurreal, dry: bool) -> int:
    """Seed integration rows for the 5 toolkits actually connected via Composio."""
    integrations = [
        {
            "slug": "gmail", "name": "Gmail", "category": "email",
            "frequency": "high",
            "description": "Google email service. Primary inbox surfaces sponsor + recruiter signal.",
            "user_purpose": "Capture sponsor outreach (Cognition coupon), event reminders (Luma hackathon), and notification signal.",
        },
        {
            "slug": "slack", "name": "Slack", "category": "messaging",
            "frequency": "high",
            "description": "Team chat for the Agemo / CodeWords workspace.",
            "user_purpose": "Surface recurring announcements, meeting recaps, compliance flags (SOC 2).",
        },
        {
            "slug": "github", "name": "GitHub", "category": "code",
            "frequency": "high",
            "description": "Code hosting for the microbots project and related repos.",
            "user_purpose": "Track in-flight PRs and authorizations (Devin.ai integration).",
        },
        {
            "slug": "notion", "name": "Notion", "category": "docs",
            "frequency": "medium",
            "description": "Internal knowledge base + meeting notes.",
            "user_purpose": "Surface session notes and content guidelines (Rebecca docs).",
        },
        {
            "slug": "linear", "name": "Linear", "category": "issue-tracker",
            "frequency": "medium",
            "description": "Issue + project tracking for marketing-site migration and influencer marketing.",
            "user_purpose": "Detect canceled/done clusters that suggest scope shifts (Sophie SOW, Creator Program).",
        },
    ]
    if dry:
        return len(integrations)
    for i in integrations:
        rid = f"integration:{i['slug']}"
        await db.query(f"DELETE {rid};")
        await db.query(f"CREATE {rid} CONTENT $p;", {"p": i})
    return len(integrations)


async def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--dry", action="store_true")
    args = p.parse_args()

    url = os.environ.get("SURREAL_URL", "ws://localhost:8000/rpc")
    db = AsyncSurreal(url)
    await db.connect()
    await db.signin({"username": os.environ["SURREAL_USER"], "password": os.environ["SURREAL_PASS"]})
    await db.use(os.environ["SURREAL_NS"], os.environ["SURREAL_DB"])

    log.info("===== STEP 1: cleanup test pollution =====")
    counts = await cleanup_pollution(db, dry=args.dry)
    for tbl, n in counts.items():
        log.info("  %s: %d row(s) %s", tbl, n, "would delete" if args.dry else "deleted")

    log.info("===== STEP 2: backfill memory required fields =====")
    n = await backfill_memories(db, dry=args.dry)
    log.info("  %d memory row(s) %s", n, "would update" if args.dry else "updated")

    log.info("===== STEP 3: real user_profile:default =====")
    await ensure_user_profile(db, dry=args.dry)
    log.info("  user_profile:default %s", "would create/replace" if args.dry else "created")

    log.info("===== STEP 4: seed integration rows =====")
    n = await seed_integrations(db, dry=args.dry)
    log.info("  %d integration row(s) %s", n, "would create" if args.dry else "created")

    await db.close()


if __name__ == "__main__":
    asyncio.run(main())
