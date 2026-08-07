# review-ai

Basic Node.js (Express) API with an automated AI code review pipeline: every pull request is reviewed against the rules in [`GUIDELINES.md`](GUIDELINES.md), and violations are posted as comments directly on the PR.

## Running the app

```bash
npm install
npm start          # or: npm run dev (auto-reload)
```

Endpoints:

| Method | Path        | Description          |
|--------|-------------|----------------------|
| GET    | `/health`   | Health check         |
| GET    | `/users`    | List users           |
| GET    | `/users/:id`| Get a user by id     |
| POST   | `/users`    | Create a user (`{ name, email }`) |

## How the review pipeline works

1. A pull request is opened (or updated) against the repository.
2. The GitHub Action in [`.github/workflows/code-review.yml`](.github/workflows/code-review.yml) runs [`scripts/ai-review.mjs`](scripts/ai-review.mjs).
3. The script reads `GUIDELINES.md`, diffs the PR against the base branch, and asks the OpenAI API to check every changed line against the guidelines.
4. For each violation it posts an **inline comment** on the exact file/line, quoting the guideline broken and suggesting a fix.
5. It finishes with a **summary comment** on the PR (verdict + table of violations).

Only guideline violations are reported — generic review opinions are out of scope by design.

## Setup (one time)

1. Add your OpenAI API key as a repository secret:
   - GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `OPENAI_API_KEY`
2. Edit `GUIDELINES.md` with your own coding guidelines — the review enforces whatever is written there.

## Testing the pipeline

Create a branch with a deliberate violation (e.g. add a `console.log`, use `var`, or hardcode a fake API key), open a PR to `main`, and watch the review comments appear.
