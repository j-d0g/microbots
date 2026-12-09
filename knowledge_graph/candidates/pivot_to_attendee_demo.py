"""Pivot the demo from the Cognition-coupon story to the LinkedIn-attendee
analysis story.

Drops:
- Cognition / Nader Dabit / Devin / Devin.ai Integration entities + their edges
- automation_candidate:luma_hackathon_devin_coupon
- automation_candidate:soc2_harness_review
- Memories about SOC 2, Skool community, CodeWords-vs-n8n, Devin coupon, Devin auth

Adds:
- Render Workflows tool entity (sponsor relevance)
- automation_candidate:luma_attendee_analysis (new hero)
- Evidence edges Luma <-> attendee analysis <-> Render Workflows

Rewrites:
- entities/event/luma-hackathon.md to centre the attendee-analysis story
- user_profile.preferences.demo_event stays; drop hackathon coupon mention

Idempotent. Deletes by id then recreates.

    cd knowledge_graph && uv run python -m candidates.pivot_to_attendee_demo
"""
from __future__ import annotations

import asyncio
import logging
import os

from surrealdb import AsyncSurreal

log = logging.getLogger("candidates.pivot")
logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


COGNITION_ENTITY_NAMES = ["Cognition", "Nader Dabit", "Devin", "Devin.ai Integration"]

DROP_CANDIDATE_IDS = [
    "automation_candidate:luma_hackathon_devin_coupon",
    "automation_candidate:soc2_harness_review",
]

# Memory content fingerprints to drop
DROP_MEMORY_PATTERNS = [
    "SOC 2",
    "Skool community",
    "CodeWords is a better choice than n8n",
    "Cognition",
    "Devin coupon",
    "Devin (Pro, Max",
    "Devin.ai Integration",
    "third-party GitHub application",
    "Anthropic Sonnet 4.6",  # tied to microbot-harness specifics that no longer matter
]

# Chats to drop (Cognition-coupon storyline + GitHub auth)
DROP_CHAT_TITLE_FRAGMENTS = [
    "Cognition Coupon",
    "GitHub Third-Party Application Authorization",
]


LUMA_EVENT_PAGE_NEW_CONTENT = """# Luma Hackathon: To The Americas!

> Parent: [entities/agents.md](entities/agents.md)

## Event

**Luma Hackathon — "To The Americas!"** by Unicorn Mafia
- **When:** Sat 25 Apr 09:00 → Sun 26 Apr 09:00 BST
- **Where:** Encode Hub, London (in-person)
- **Platform:** Luma (https://luma.com/<event-link>)
- **Your project:** [microbots](entities/project/agents.md) — agent-memory graph

## What the agent noticed

You confirmed attendance and you've been heads-down shipping the microbots
PRs all week. What you **haven't** done yet: looked at who else is in the
room. Luma exposes the attendee list. With ~150 attendees and a one-day
window, manually triaging "who should I talk to" is the kind of task humans
silently skip — and exactly the kind a memory-graph agent can do for you in
parallel.

## The proposed move

**Hackathon attendee network analysis.**
Trigger one Render Workflows fan-out:

```
analyze_event_attendees(event="umhack")
  ↳ pull Luma attendee list
  ↳ fan-out (1 sub-workflow per attendee, parallel)
       ↳ enrich via LinkedIn / GitHub / Twitter handles
       ↳ score on tech-stack overlap with j-d0g/microbots
       ↳ score on agentic-eng / memory-graph alignment
  ↳ rank top 5 → return shortlist with 1-line "why you should talk" pitch
```

The agent surfaces 5 candidates worth approaching at the next break.
Each card: name + handles + 1-sentence shared-context hook the agent
drafted from their public work. You decide who you actually message.

## Why this works as a demo moment

- **Cross-tool reach:** Luma → LinkedIn → GitHub → Twitter, four signals merged.
- **Render Workflows fan-out:** the natural showcase — N attendees → N
  parallel sub-workflows → ranked merge. Maps cleanly to Render's
  primitive without hand-waving.
- **Time-sensitive:** only useful before the event ends.
- **Universal:** every hackathon attendee, every conference-goer, every
  "I'm at $event tomorrow, who else is here?" moment.
- **Agent earns trust:** it doesn't message anyone — it surfaces a list
  and a hook for each. You stay in the loop.

## Connected entities

- **Hosts/venue:** Unicorn Mafia · Encode Hub · Luma (platform)
- **Your entry:** microbots ↔ j-d0g/microbots ↔ microbot-harness-frontend ↔ microbot-harness-mcp
- **Sponsor primitive in play:** Render Workflows (parallel fan-out)
- **Collaborator:** desmondzee

## Source signals

- *Unicorn Mafia Hackathon - To The Americas! Starting in 1 Hour* (gmail)
- *Update for To The Americas Hackathon* (gmail)
- Active microbots PRs (github)
"""


async def main() -> None:
    url = os.environ.get("SURREAL_URL", "ws://localhost:8000/rpc")
    db = AsyncSurreal(url)
    await db.connect()
    await db.signin({"username": os.environ["SURREAL_USER"], "password": os.environ["SURREAL_PASS"]})
    await db.use(os.environ["SURREAL_NS"], os.environ["SURREAL_DB"])

    # ─── 1. Drop Cognition / Nader / Devin entities + their edges ─────────
    log.info("===== drop Cognition storyline entities =====")
    for name in COGNITION_ENTITY_NAMES:
        rows = await db.query("SELECT id FROM entity WHERE name = $n;", {"n": name})
        for r in rows or []:
            rid = str(r["id"])
            for edge in [
                "chat_mentions", "related_to_entity", "appears_in",
                "memory_about", "skill_uses", "candidate_evidence_entity",
            ]:
                try:
                    await db.query(f"DELETE {edge} WHERE in = $i OR out = $i;", {"i": rid})
                except Exception:
                    pass
            await db.query(f"DELETE {rid};")
            log.info("  dropped %s (%s)", rid, name)

    # ─── 2. Drop the Cognition + SOC 2 candidates ─────────────────────────
    log.info("===== drop coupon + SOC 2 candidates =====")
    for cid in DROP_CANDIDATE_IDS:
        for edge in ("candidate_evidence_chat", "candidate_evidence_entity", "candidate_evidence_memory"):
            await db.query(f"DELETE {edge} WHERE in = {cid};")
        await db.query(f"DELETE {cid};")
        log.info("  dropped %s", cid)

    # ─── 3. Drop internal memories ────────────────────────────────────────
    log.info("===== drop internal memories =====")
    rows = await db.query("SELECT id, content FROM memory;")
    dropped_mem = 0
    for r in rows or []:
        content = r.get("content") or ""
        if any(p.lower() in content.lower() for p in DROP_MEMORY_PATTERNS):
            rid = str(r["id"])
            await db.query(f"DELETE memory_about WHERE in = $i;", {"i": rid})
            await db.query(f"DELETE candidate_evidence_memory WHERE out = $i;", {"i": rid})
            await db.query(f"DELETE {rid};")
            dropped_mem += 1
    log.info("  dropped %d memor(y/ies)", dropped_mem)

    # ─── 4. Drop coupon + auth chats ──────────────────────────────────────
    log.info("===== drop coupon + auth chats =====")
    rows = await db.query("SELECT id, title FROM chat;")
    dropped_chat = 0
    for r in rows or []:
        title = r.get("title") or ""
        if any(frag in title for frag in DROP_CHAT_TITLE_FRAGMENTS):
            rid = str(r["id"])
            for edge in ("chat_mentions", "chat_yields", "chat_from", "skill_derived_from", "candidate_evidence_chat"):
                try:
                    await db.query(f"DELETE {edge} WHERE in = $i OR out = $i;", {"i": rid})
                except Exception:
                    pass
            await db.query(f"DELETE {rid};")
            dropped_chat += 1
            log.info("  dropped chat: %s", title)
    log.info("  dropped %d chat(s)", dropped_chat)

    # ─── 5. Add Render Workflows entity ───────────────────────────────────
    log.info("===== ensure Render Workflows entity =====")
    await db.query("DELETE entity:render_workflows;")
    await db.query("""
        CREATE entity:render_workflows CONTENT {
            name: 'Render Workflows',
            entity_type: 'tool',
            description: 'Render\\'s durable parallel-workflow primitive. Enables fan-out across N independent sub-workflows with ranked merge. Used by microbots to enrich hackathon attendees from social signals in parallel.',
            tags: ['sponsor','workflow-engine','fan-out','parallel'],
            aliases: ['Render','Render.com Workflows']
        };
    """)
    luma_rows = await db.query("SELECT id FROM entity WHERE name = 'Luma Hackathon: To The Americas!';")
    if luma_rows:
        await db.query(f"RELATE entity:render_workflows -> related_to_entity -> {luma_rows[0]['id']};")

    # ─── 6. Add the new hero candidate ────────────────────────────────────
    log.info("===== create attendee-analysis hero candidate =====")
    await db.query("DELETE automation_candidate:luma_attendee_analysis;")
    await db.query("""
        CREATE automation_candidate:luma_attendee_analysis CONTENT {
            title: 'Profile your fellow Luma Hackathon attendees before pitch day',
            story: 'You confirmed attendance to Unicorn Mafia\\'s To The Americas! hackathon (Sat 25 - Sun 26 Apr at Encode Hub London via Luma). Luma exposes the attendee list — currently un-mined. With ~150 attendees and a one-day window, manually triaging who you should talk to is the kind of work humans silently skip. The agent can fan out across all of them in parallel via Render Workflows, enrich each from public LinkedIn / GitHub / Twitter signals, score on tech-stack overlap with j-d0g/microbots and on agentic-engineering / memory-graph alignment, and surface a ranked top-5 with a 1-line conversation hook for each. You stay in the loop on actual outreach.',
            suggested_action: 'Trigger analyze_event_attendees(event=\"umhack\"). Render Workflows fans out one sub-workflow per attendee (LinkedIn snapshot + GitHub repo summary + recent tweets), ranks by overlap with your active project, returns a top-5 shortlist with conversation hooks the agent drafted. You decide who to message. No outbound side-effects without your click.',
            status: 'open',
            time_sensitive_until: d'2026-04-26T17:00:00Z'
        };
    """)
    await db.query("""
        UPDATE automation_candidate:luma_attendee_analysis SET
            signal_axes.commercial = 'high',
            signal_axes.time_sensitivity = 'high',
            signal_axes.agent_actionability = 'high',
            signal_axes.cross_tool_density = 4,
            signal_axes.sponsor_primitive = 'Render Workflows fan-out',
            signal_axes.universality = 'every conference / hackathon / event';
    """)

    # Wire evidence — Luma source chats + Luma entity + Render Workflows entity
    luma_chats = await db.query("""
        SELECT id FROM chat WHERE
            string::contains(title ?? '', 'Unicorn Mafia Hackathon')
         OR string::contains(title ?? '', 'Update for To The Americas');
    """)
    for r in luma_chats or []:
        await db.query(f"RELATE automation_candidate:luma_attendee_analysis -> candidate_evidence_chat -> {r['id']};")
        log.info("  wired evidence chat: %s", r['id'])
    for ename in ["Luma Hackathon: To The Americas!", "Render Workflows", "Luma", "Unicorn Mafia", "Encode Hub"]:
        rows = await db.query("SELECT id FROM entity WHERE name = $n;", {"n": ename})
        for r in rows or []:
            await db.query(f"RELATE automation_candidate:luma_attendee_analysis -> candidate_evidence_entity -> {r['id']};")

    # ─── 7. Rewrite the Luma event wiki page ──────────────────────────────
    log.info("===== rewrite Luma event wiki page =====")
    await db.query("DELETE wiki_page WHERE path = 'entities/event/luma-hackathon.md';")
    await db.query(
        "CREATE wiki_page CONTENT $p;",
        {"p": {
            "path": "entities/event/luma-hackathon.md",
            "layer": "entities",
            "depth": 3,
            "title": "Luma Hackathon: To The Americas!",
            "content": LUMA_EVENT_PAGE_NEW_CONTENT,
            "token_budget": 2500,
            "updated_by": "demo-anchor",
        }},
    )

    # ─── 8. Tidy user_profile preferences (drop hackathon coupon ref) ─────
    await db.query("""
        UPDATE user_profile:default SET
            preferences.demo_event = 'Luma Hackathon: To The Americas! (Apr 25-26, Encode Hub London)';
    """)

    log.info("===== done — pivot complete =====")
    await db.close()


if __name__ == "__main__":
    asyncio.run(main())
