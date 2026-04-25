# Contributing

Thanks for considering a contribution.

This project is intentionally small and practical. The goal is an Apple Notes MCP that works well with AI clients, especially for querying notes, organizing notes, and moving notes across accounts.

## Local Setup

```bash
npm install
npm run build
```

## Before Opening a PR

Run:

```bash
npm run typecheck
npm run build
```

If your change touches Apple Notes automation, test it on macOS with a temporary note. Prefer reversible tests:

1. Create a temporary note.
2. Read it.
3. Search for it.
4. Update it.
5. Move it if relevant.
6. Delete it.
7. Confirm it no longer appears in active search results.

## Design Principles

- Prefer stable Apple Notes IDs for follow-up actions.
- Keep risky operations dry-run friendly.
- Do not read or write the private Notes database directly.
- Make tool responses easy for AI clients to reason about.
- Keep the README understandable for people who just want their notes to work with their AI tools.

## Apple Notes Automation

Apple Notes scripting has real macOS-specific behavior. If you change AppleScript, include the macOS version you tested with in the PR.

Cross-account moves need special care. Native AppleScript moves can trigger Core Data cross-store errors, so the server uses copy-then-delete for cross-account moves.
