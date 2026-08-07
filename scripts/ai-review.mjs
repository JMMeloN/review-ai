/**
 * AI guideline review for pull requests.
 *
 * Reads GUIDELINES.md, diffs the PR against its base branch, asks the OpenAI
 * API for guideline violations, then posts inline comments plus a summary
 * comment on the PR via the GitHub API.
 *
 * Required env vars (provided by the workflow):
 *   OPENAI_API_KEY, GITHUB_TOKEN, REPO, PR_NUMBER, BASE_REF, HEAD_SHA
 * Optional:
 *   OPENAI_MODEL (default: gpt-4o)
 */
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const {
  OPENAI_API_KEY,
  GITHUB_TOKEN,
  REPO,
  PR_NUMBER,
  BASE_REF,
  HEAD_SHA,
} = process.env;
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o';

const MAX_DIFF_CHARS = 90_000;

function fail(message) {
  console.error(message);
  process.exit(1);
}

for (const [name, value] of Object.entries({ OPENAI_API_KEY, GITHUB_TOKEN, REPO, PR_NUMBER, BASE_REF, HEAD_SHA })) {
  if (!value) fail(`Missing required environment variable: ${name}`);
}

const guidelines = readFileSync('GUIDELINES.md', 'utf8');

let diff = execSync(`git diff origin/${BASE_REF}...HEAD -- . ':!package-lock.json'`, {
  maxBuffer: 20 * 1024 * 1024,
}).toString();

if (!diff.trim()) {
  console.log('Empty diff, nothing to review.');
  process.exit(0);
}

let truncated = false;
if (diff.length > MAX_DIFF_CHARS) {
  diff = diff.slice(0, MAX_DIFF_CHARS);
  truncated = true;
}

const responseSchema = {
  type: 'object',
  properties: {
    violations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          file: { type: 'string', description: 'Repo-relative path of the file' },
          line: { type: 'integer', description: 'Line number in the NEW version of the file (computed from the diff hunk headers)' },
          guideline: { type: 'string', description: 'Guideline section and rule violated, e.g. "5. Code style — no console.log"' },
          explanation: { type: 'string', description: 'Why this code violates the guideline' },
          suggestion: { type: 'string', description: 'Concrete fix' },
        },
        required: ['file', 'line', 'guideline', 'explanation', 'suggestion'],
        additionalProperties: false,
      },
    },
  },
  required: ['violations'],
  additionalProperties: false,
};

const systemPrompt = `You are an automated code reviewer. Your ONLY job is to check a pull request diff against the project's coding guidelines and report violations.

Rules:
- Report ONLY violations of the guidelines document provided. No generic code review opinions, no style preferences beyond the guidelines, no unrelated bug hunting.
- Review ONLY lines added or modified in the diff (lines starting with "+"). Ignore pre-existing code and removed lines.
- For each violation, compute "line" as the line number in the NEW version of the file, using the @@ hunk headers (e.g. "@@ -a,b +c,d @@" means the section after it starts at line c in the new file; count only context and "+" lines from there).
- If there are no violations, return an empty violations array.
- Write "guideline", "explanation" and "suggestion" in Brazilian Portuguese (pt-BR). Keep code identifiers, file paths and technical terms as-is.`;

const userPrompt = `## Coding guidelines (GUIDELINES.md)

${guidelines}

## Pull request diff${truncated ? ' (truncated)' : ''}

\`\`\`diff
${diff}
\`\`\``;

async function callOpenAI() {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'guideline_review', strict: true, schema: responseSchema },
      },
    }),
  });
  if (!res.ok) {
    fail(`OpenAI API error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}

async function github(path, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) };
}

const { violations } = await callOpenAI();
console.log(`Model reported ${violations.length} violation(s).`);

// Post inline comments one by one; a comment can fail with 422 when its line
// is not part of the diff (e.g. the model miscounted) — those violations are
// still listed in the summary table below.
const failedInline = [];
for (const v of violations) {
  const comment = await github(`/repos/${REPO}/pulls/${PR_NUMBER}/comments`, {
    commit_id: HEAD_SHA,
    path: v.file,
    line: v.line,
    side: 'RIGHT',
    body: `**Violação de diretriz: ${v.guideline}**\n\n${v.explanation}\n\n**Sugestão:** ${v.suggestion}`,
  });
  if (!comment.ok) {
    console.warn(`Inline comment failed for ${v.file}:${v.line} (${comment.status})`);
    failedInline.push(v);
  }
}

let summary;
if (violations.length === 0) {
  summary = '✅ **Revisão de diretrizes (IA):** nenhuma violação de diretriz encontrada neste PR.';
} else {
  const rows = violations
    .map((v) => `| \`${v.file}\` | ${v.line} | ${v.guideline} |`)
    .join('\n');
  summary = [
    `⚠️ **Revisão de diretrizes (IA):** ${violations.length} violação(ões) de diretriz encontrada(s).`,
    '',
    '| Arquivo | Linha | Diretriz |',
    '|---------|-------|----------|',
    rows,
  ].join('\n');
  if (failedInline.length > 0) {
    summary += `\n\n<details><summary>${failedInline.length} apontamento(s) não puderam ser anexados como comentário inline</summary>\n\n${failedInline
      .map((v) => `- \`${v.file}:${v.line}\` — **${v.guideline}**: ${v.explanation} _Sugestão:_ ${v.suggestion}`)
      .join('\n')}\n\n</details>`;
  }
  if (truncated) {
    summary += '\n\n> Observação: o diff foi truncado na revisão por exceder o limite de tamanho.';
  }
}

const summaryResult = await github(`/repos/${REPO}/issues/${PR_NUMBER}/comments`, { body: summary });
if (!summaryResult.ok) {
  fail(`Failed to post summary comment (${summaryResult.status}): ${JSON.stringify(summaryResult.data)}`);
}
console.log('Review posted.');
