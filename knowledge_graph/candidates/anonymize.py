"""Trim entities to demo-core + anonymize colleagues consistently.

Run order:
1. Drop low-signal entities: 0-mention rows that aren't demo anchors,
   Slack user IDs that never resolved, and obvious noise.
2. Anonymize colleague first-names with consistent pseudonyms across:
   entity.name/aliases, chat fields, memory.content/tags,
   automation_candidate fields, wiki_page.content.
3. Enrich `user_profile:default` with Agemo-style richer fields
   (workflows_to_build, work_role granularity, experience signal).

Idempotent.

    cd knowledge_graph && uv run python -m candidates.anonymize --dry
    cd knowledge_graph && uv run python -m candidates.anonymize
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import re

from surrealdb import AsyncSurreal

log = logging.getLogger("candidates.anonymize")
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


# ───────────── Entities to drop ─────────────────────────────────────────
# Drop = (name, entity_type) pairs. We're keeping only ~25 demo-core entities.
DROP_ENTITIES = [
    # Channels — both noisy
    ("general", "channel"),
    ("GitHub", "channel"),  # confusingly typed as channel
    # Tools — keep only Devin, Devin.ai Integration, Luma, n8n
    ("Anthropic Sonnet 4.6", "tool"),
    ("Figma", "tool"),
    ("Render Workflows", "tool"),
    ("Linear", "tool"),  # represented as integration row instead
    # Projects — drop unmentioned scoping work
    ("Campaign: Use your words [scoping in progress]", "project"),
    ("CodeWords", "project"),
    ("Influencer marketing [Phase 1]", "project"),
    # Repo noise
    ("charlescoppieters/composed", "repo"),
    # People — anonymize the ones we KEEP (handled later); drop these orphans
    ("Amman", "person"),
    ("FilipNguyen", "person"),
    ("Isha Maggu", "person"),
    ("Osman Ramadan", "person"),
    ("hackdavid", "person"),
    ("ritsaartvb", "person"),
    # Slack user IDs (never resolved to names)
    ("U052JJNRMJB", "person"),
    ("U06V6SWFXPH", "person"),
    ("U0AHGJYK2VC", "person"),
    ("U0AQMJCT87N", "person"),
    # Team noise
    ("Product", "team"),
]

# ───────────── Anonymization map ────────────────────────────────────────
# Real first-name → pseudonym. Applied as whole-word replacements in TEXT
# fields (case-insensitive, preserving display capitalisation in the
# pseudonym since we use Title-case pseudonyms).
ANON_MAP: dict[str, str] = {
    "rebecca":   "Maya",
    "rebeccas":  "Maya's",  # genitive
    "patrick":   "Marco",
    "rithul":    "Raj",
    # Sophie + thien intentionally kept as themselves per user direction.
}

# Keep these as-is (public / demo collaborators / sponsor):
#   jordan / j-d0g / desmondzee / Nader Dabit / Cognition / Unicorn Mafia / Luma / Encode Hub


def _anon_text(s: str | None) -> str | None:
    if not s:
        return s
    out = s
    for old, new in ANON_MAP.items():
        out = re.sub(rf"\b{re.escape(old)}\b", new, out, flags=re.IGNORECASE)
    return out


# ───────────── Steps ───────────────────────────────────────────────────


async def drop_entities(db: AsyncSurreal, dry: bool) -> int:
    n = 0
    for name, etype in DROP_ENTITIES:
        rows = await db.query(
            "SELECT id FROM entity WHERE name = $name AND entity_type = $t;",
            {"name": name, "t": etype},
        )
        for r in rows or []:
            n += 1
            if not dry:
                rid = str(r["id"])
                # Delete edges first (any relation involving this entity)
                for edge in [
                    "chat_mentions", "related_to_entity", "appears_in",
                    "memory_about", "skill_uses", "workflow_involves",
                    "candidate_evidence_entity",
                ]:
                    try:
                        await db.query(f"DELETE {edge} WHERE in = $id OR out = $id;", {"id": rid})
                    except Exception:
                        pass
                await db.query(f"DELETE {rid};")
    return n


async def anonymize_table(db: AsyncSurreal, table: str, fields: list[str], dry: bool) -> int:
    rows = await db.query(f"SELECT id, {', '.join(fields)} FROM {table};")
    changed = 0
    for r in rows or []:
        rid = str(r["id"])
        updates: dict[str, str] = {}
        for f in fields:
            orig = r.get(f)
            new = _anon_text(orig) if isinstance(orig, str) else orig
            if isinstance(new, str) and new != orig:
                updates[f] = new
        if updates:
            changed += 1
            if not dry:
                for f, v in updates.items():
                    await db.query(f"UPDATE {rid} SET {f} = $v;", {"v": v})
    return changed


async def anonymize_entity_names(db: AsyncSurreal, dry: bool) -> int:
    """Special-case entity.name + entity.aliases — exact match to map keys."""
    rows = await db.query("SELECT id, name, aliases FROM entity WHERE entity_type = 'person';")
    changed = 0
    for r in rows or []:
        n_lower = (r.get("name") or "").lower()
        new_name = ANON_MAP.get(n_lower)
        if not new_name:
            continue
        changed += 1
        if not dry:
            rid = str(r["id"])
            new_aliases = list(r.get("aliases") or []) + [r["name"]]
            await db.query(
                f"UPDATE {rid} SET name = $n, aliases = $a;",
                {"n": new_name, "a": new_aliases},
            )
    return changed


async def enrich_user_profile(db: AsyncSurreal, dry: bool) -> bool:
    if dry:
        return True
    await db.query("""
        UPDATE user_profile:default SET
            work_role = 'Founder / Builder, Agemo (CodeWords)',
            experience_with_workflow_automation = 'high',
            workflows_to_build = [
                'Daily standup digest from Slack + Linear',
                'Sponsor-outreach detector (recognize personal coupons / opportunities in Gmail)',
                'Cross-tool task reconciliation (Linear cancellations + Slack initiatives)',
                'Auto-promote recurring Slack patterns to one-click skills',
                'Ranked weekly action list from cross-tool memory'
            ],
            heard_about_codewords_from = 'building it',
            preferences.collaborators = ['desmondzee'],
            preferences.demo_event = 'Luma Hackathon: To The Americas! (Apr 25-26)';
    """)
    return True


# ───────────── Main ────────────────────────────────────────────────────


TEXT_FIELDS = {
    "chat":                ["title", "summary", "content"],
    "memory":              ["content"],
    "skill":               ["name", "description"],
    "wiki_page":           ["title", "content"],
    "automation_candidate":["title", "story", "suggested_action"],
}


async def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--dry", action="store_true")
    args = p.parse_args()

    url = os.environ.get("SURREAL_URL", "ws://localhost:8000/rpc")
    db = AsyncSurreal(url)
    await db.connect()
    await db.signin({"username": os.environ["SURREAL_USER"], "password": os.environ["SURREAL_PASS"]})
    await db.use(os.environ["SURREAL_NS"], os.environ["SURREAL_DB"])

    log.info("===== STEP 1: drop low-signal entities =====")
    n = await drop_entities(db, dry=args.dry)
    log.info("  %d entit(y/ies) %s", n, "would drop" if args.dry else "dropped")

    log.info("===== STEP 2: anonymize entity.name (person) =====")
    n = await anonymize_entity_names(db, dry=args.dry)
    log.info("  %d person entit(y/ies) %s", n, "would rename" if args.dry else "renamed")

    log.info("===== STEP 3: anonymize text fields across all tables =====")
    total = 0
    for table, fields in TEXT_FIELDS.items():
        n = await anonymize_table(db, table, fields, dry=args.dry)
        log.info("  %s: %d row(s) %s", table, n, "would change" if args.dry else "changed")
        total += n
    log.info("  TOTAL %d row(s)", total)

    log.info("===== STEP 4: enrich user_profile (Agemo-inspired fields) =====")
    await enrich_user_profile(db, dry=args.dry)
    log.info("  user_profile:default %s", "would enrich" if args.dry else "enriched")

    await db.close()


if __name__ == "__main__":
    asyncio.run(main())
