# Code Guidelines

> **NOTE:** This is a starter guidelines document. Replace or extend the rules below with your own — the automated PR review reads this file and flags anything in the diff that violates it.

## 1. Naming

- Variables and functions use `camelCase`; classes use `PascalCase`; constants use `UPPER_SNAKE_CASE`.
- Names must be descriptive — no single-letter names outside of short callbacks/loop indexes.
- File names use `kebab-case` (e.g. `user-service.js`).

## 2. Functions

- A function does one thing. If it needs "and" to describe it, split it.
- Maximum ~30 lines per function; extract helpers beyond that.
- Prefer early returns over deeply nested `if/else` (max 2 levels of nesting).

## 3. Error handling

- Never swallow errors silently — always log or propagate them.
- API routes must return proper HTTP status codes (400 for validation, 404 for not found, 500 for unexpected errors).
- Do not expose internal error details (stack traces, SQL, file paths) in API responses.

## 4. Security

- Never commit secrets, API keys, tokens, or passwords — use environment variables.
- Always validate and sanitize user input at API boundaries.
- Do not build queries or shell commands by string concatenation with user input.

## 5. Code style

- No `console.log` left in production code paths (use a logger or remove it; `console.error` in the central error handler is acceptable).
- No commented-out code committed to the repository.
- No unused variables, imports, or dead code.
- Use `const` by default, `let` only when reassignment is needed, never `var`.

## 6. API design

- Routes are plural nouns (`/users`, not `/getUser`).
- Request bodies must be validated before use.
- Responses are always JSON with a consistent shape (`{ error: "..." }` for failures).

## 7. Commits & PRs

- Keep PRs focused — one logical change per PR.
- New endpoints or non-trivial logic should include at least a brief note in the PR description explaining the intent.
