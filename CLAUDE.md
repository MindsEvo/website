# MindsEvo Claude Code Guide

## Scope
MindsEvo is a personal project. Keep its project context, documentation, repository workflow, and decisions separate from QNX/company work.

This project inherits the global working agreement from `/home/xliu/CLAUDE.md`.

## Context discipline
- Use this project directory as the primary Claude Code context for MindsEvo work.
- Load only the files and history relevant to the current task.
- Do not automatically load QNX, GitLab, Coverity, unit-test, BSP, or unrelated project material.
- Do not rely on a large old conversation as the authoritative source of project knowledge.

## Knowledge placement
- Treat the project files and maintained project documentation as the authoritative technical context.
- Keep reusable MindsEvo knowledge in this project’s documentation.
- Keep specialized workflows on demand rather than loading them into every session.
- Use persistent memory only for concise durable preferences, facts, lessons, and pointers that remain useful across sessions.
- Keep active investigation and transient reasoning in the current conversation.

## Go course board sizes
- Keep the existing 9x9, 13x13, and 19x19 support, including local examples that already support all three sizes.
- Treat 19x19 as the main learning goal; opening and middlegame lessons use 19x19 to develop whole-board thinking.
- Use 9x9 to learn local concepts and experience a complete game quickly. Offer 13x13 as an optional further transition, not a required stage.
- Encourage an early transition to 19x19 without imposing a fixed duration; avoid treating small-board whole-game strategy as interchangeable with 19x19 strategy.
- Add vivid comparisons and standard-board examples as needed during future course development; preserve existing material unless a change is requested.

## Repository boundary
- MindsEvo is maintained as a personal project intended for GitHub-oriented work.
- Do not apply QNX company, GitLab, Coverity, SPI unit-test, or BSP-integration procedures unless explicitly requested for a relevant task.
