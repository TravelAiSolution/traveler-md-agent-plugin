# CLAUDE.md

Guidance for Claude Code working in this repository.

## Project shape

This repo is an [Agent Plugins v1.0.0](https://agent-plugins.org/specification) package for the
traveler.md MCP server. **It is content, not an application.** There is no server and no
framework. The only build step is `pnpm pack:openai`, which zips these files for the OpenAI plugin
directory (see Conventions). The deliverables are:

```
plugin.json                  # portable manifest (closed schema, 10 permitted fields, plus `logo`)
mcp.json                     # one streamable-http MCP server (closed schema)
.mcp.json                    # byte copy of mcp.json, for Grok Build (pnpm validate checks it)
skills/travelermd/           # the mechanics skill: SKILL.md + references/
skills/<workflow>/           # six workflow skills, each SKILL.md + its own references/
assets/                      # brand marks referenced by the install-surface metadata
.agents/plugins/             # marketplace entry: distribution, not a plugin component
.cursor-plugin/plugin.json   # Cursor listing metadata only: displayName + logo
.grok-plugin/plugin.json     # Grok Build manifest: shared fields + logo, no components
scripts/                     # validation tooling and the OpenAI ZIP packer, not part of the plugin
```

The single most important property is that **the skill's factual claims are true**. It states
argument names, section names, sentence caps, trip statuses, OAuth scopes and error codes
explicitly. Every one of those is a claim about a live production API. A wrong claim is worse than
no skill, because an agent will act on it against a real traveler's data.

Every claim is verifiable against the traveler.md server's own schema definitions. The map from a
class of claim to the file that defines it lives with the server, in `docs/agent-plugin.md` in that
repository, together with the command that regenerates `scripts/fixtures/live-surface.json`. Both need
a server checkout, so neither belongs in this public repo.

## Commands

```bash
pnpm validate       # spec conformance: both closed schemas + the structural rules
                    # they cannot express (version match, HTTPS, no credentials in
                    # headers, skill discovery, frontmatter, links, containment)
pnpm self-test      # injects faults one at a time, into BOTH checkers, and asserts
                    # each is caught by its intended check, so neither can pass
                    # vacuously (SELFTEST_CONCURRENCY=1 to serialise when debugging)
pnpm check-drift    # the skill's tables vs scripts/fixtures/live-surface.json
pnpm test           # all three, in that order
pnpm pack:openai    # builds dist/traveler-md-openai-<version>.zip for the OpenAI
                    # plugin directory, after the checks validate runs plus
                    # one more: no dotfile in the pack

pnpm lint           # oxlint: fast local pass, warnings allowed
pnpm lint:ci        # oxlint --deny-warnings: the CI gate
pnpm lint:fix       # oxlint --fix
pnpm format         # oxfmt .
pnpm format:check   # oxfmt --check .
```

There is deliberately **no `typecheck` script**: there is no TypeScript here. If a script grows
enough to want types, add TS and port the type-aware config from the sibling repos rather than
bolting `checkJs` onto this setup.

`.oxlintrc.json` is the single lint config for both `pnpm lint` and `pnpm lint:ci`. It enables
every rule in ESLint's `js/recommended` set that oxlint implements, plus `eqeqeq`, `prefer-const`,
`no-var`, `no-unused-expressions` and `no-unused-vars` (a leading `_` marks a deliberately unused
binding). `.oxfmtrc.json` holds the formatter settings; its `ignorePatterns` keeps `scripts/schemas`
out because those files are vendored verbatim and must stay byte-for-byte identical to the
published schemas.

## Working in this repository

- **Start in a worktree.** Do every change in a new git worktree on a new branch cut from
  `origin/develop`: run `git fetch origin develop`, then
  `git worktree add --no-track .claude/worktrees/<name> -b <branch> origin/develop`. Do not
  switch branches or commit in the main checkout. It stays on its base branch. Remove the
  worktree when its pull request is merged.
- **Base branch.** Open the pull request into `develop`.
- **Finish.** When the Definition of Done holds, commit with a conventional message
  (`<type>: <description>`; types `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `perf`,
  `ci`). This repository is public and a push cannot be withdrawn: push and open a pull request
  only when a person asks in the current turn. Then watch its checks and fix what fails.
- **Never push to `main` or `develop`.** Never merge a pull request unless a person asks.
- **Never bypass a hook with `--no-verify`.** Fix the cause.

## Definition of Done

1. **A change to the skill's claims ships with the evidence.** Do not edit a cap, a section name, a
   status, a scope or an error message from memory. Read the source-of-truth file in the backend
   repo, or probe the live surface, and say in the PR what you checked it against. Name that source
   by what it is, not by its path: "the server's section descriptor", never `packages/...`. See
   "Public repo".
2. **The gates pass locally.** These are exactly what CI runs:
   ```bash
   pnpm format:check
   pnpm lint:ci
   pnpm test
   pnpm audit --audit-level=high
   ```
3. **A failing gate means fixing the cause, not bypassing it.** Never `--no-verify`. Never add an
   oxlint-disable to quiet a lint rule; never delete or weaken a check in `scripts/` to make a run
   pass. If `self-test` says a fault is no longer caught, the validator regressed.

## Public repo

**This repo is PUBLIC, and so is everything attached to it.** Not just the files: the git history,
every commit message, pull request title and body, review comment, issue, and release note. All of
it is world-readable, permanently, and all of it is a public statement about what the traveler.md
MCP server does.

Never write any of the following into any of those surfaces:

- **Internal source paths and repo names.** No `packages/...`, `apps/...` or `src/...` paths from the
  server repo, and no naming of the private repos themselves. Cite a claim by describing what
  defines it ("the server's section descriptor", "the request handler") rather than by path.
- **Internal issue and pull request numbers** from other repos. `#123` here means an issue in this
  repo; a bare number pointing anywhere else is both a leak and a broken link.
- **Infrastructure detail.** WAF rules, task definitions, log groups, runner labels, account ids,
  ARNs, non-public hostnames, database or queue names.
- **Deployment and environment state.** Which environment is running which build, what lags what,
  probe recipes for telling them apart, or the existence and naming of non-public environments.
- **Anything unshipped or roadmap-shaped.** Do not describe a fix, feature or schema change as
  forthcoming. Either it is live and documented, or it is not mentioned. "A tracked server-side fix
  will..." is the most you should ever say, with no identifier attached.
- **End-traveler data**, in examples or anywhere else. Examples use invented, neutral preferences.

All of that belongs in the server repo's `docs/`, which is private.

**A public-repo check covers the body, the commit message and the diff.** A checklist item that
scopes only to the diff is the failure mode this rule exists to prevent: the leak lands in the prose
you wrote around a clean diff.

**Editing a leak out later is not a fix.** GitHub keeps the pre-edit text of every pull request body
and comment in its revision history, viewable by anyone who can see the pull request via the
"edited" menu. Correcting the body leaves the original fully readable. The old revisions have to be
deleted one at a time in the GitHub UI, and there is no API for it. Git history is worse: once
someone has forked or cloned, a rewrite reaches nothing. Get it right the first time.

## Conventions

- **Only `skills/travelermd/` defines a section name, a sentence cap or a status.** The six workflow
  skills name sections when routing a fact, but they never restate a cap, never enumerate the status
  list, and never say which tools require `sections`. They link to the `travelermd` references
  instead. This is what keeps a server-side change a one-file edit rather than a seven-file hunt, and
  `pnpm check-drift` enforces the naming half of it: every backticked lowercase identifier in every
  skill has to be a real section, tool, argument or response field, against a closed vocabulary in
  the checker.
- **The MCP surface moving is a change to this repo.** When the backend changes a section
  descriptor, a cap, the status enum, a scope or an error message, this package is updated in the
  same pull request. Refresh `scripts/fixtures/live-surface.json` (command in the server repo, see "Project shape") and then
  fix the prose the drift check flags.
- **Never invent a claim to fill a gap.** If you cannot verify something, leave it out and say so.
  An incomplete skill is recoverable; a confidently wrong one is not.
- **The vendored schemas under `scripts/schemas/` are byte-copies of the published 1.0.0 schemas.**
  Do not reformat them, and do not hand-edit them. Spec §10.1 forbids reassigning a published schema
  identifier to different contents, which is the only reason vendoring is safe.
- **Examples never reference allergies or other medical detail.** Use neutral preferences. Same rule
  as the docs site.
- **No em dashes in prose.** House style, not lint-enforced.
- **`assets/` is copied from the published brand assets, never drawn or derived here.** The icon and
  the two lockups are byte copies of the marks the product already ships, and `brandColor` mirrors
  the coral token in the brand style guide, which is the only thing to read a brand colour from: do
  not infer one from a rendered page. Re-copy when the brand moves, and do not hand-edit, recolour or
  regenerate a mark here.
  Known limitation: the icon is a black glyph on a transparent background, so it reads poorly on a
  dark install surface, and an OpenAI host gives `composerIcon` no dark counterpart the way it does
  `logo`. Cursor uses the same icon as its listing logo, with the same problem on a dark theme. A
  light-ground icon has to arrive as a brand asset; it is not something to invent here.
- **`extensions["com.openai"]` carries presentation metadata and one pointer.** An OpenAI host
  reads `interface`, `onboardingSkill`, `apps` and `hooks` from that namespace and ignores
  everything else. Keep it to `interface` and `onboardingSkill`. `onboardingSkill` names
  `./skills/traveler-onboarding/SKILL.md`, a skill that every host already loads from `skills/`, so
  no client sees a different set of skills or a different MCP configuration. `pnpm validate` checks
  that it names the `SKILL.md` of a discovered skill. `apps` and `hooks` stay out: they would make
  the package's behaviour depend on which client installed it, and hooks are non-managed, so a
  host prompts the traveler to trust them before anything runs. Nothing portable
  goes in a vendor namespace, and no second manifest: a `.codex-plugin/plugin.json` would restate
  `name` and `version` with nothing keeping them in step, and the `extensions` entry wins anyway.
  This rule is about `plugin.json`. The OpenAI plugin directory submission ZIP also needs
  `extensions["com.openai"].auth` on the MCP server entry, and that block is added only at pack time
  by `scripts/pack-openai.mjs`, never committed: the 1.0.0 server entry is closed, and spec 7.2.1
  makes a conforming client skip a server entry with an unknown field. The values live in one
  constant in that script, and their source is the authorization server's published metadata
  (`https://connect.traveler.md/.well-known/oauth-authorization-server`). The ZIP is an allow-list:
  root `plugin.json` and `mcp.json`, `skills/`, `assets/`, `LICENSE` and `README.md`. `pnpm validate`
  runs the packer's checks on every test run, so the block and the file list are checked without a
  ZIP being built. The one exception is the dotfile check: only `pnpm pack:openai` runs it, so an
  untracked `.DS_Store` does not fail `pnpm validate`, but it does stop the ZIP. OpenAI's rules are at <https://developers.openai.com/plugins/deploy/submission>
  and <https://developers.openai.com/plugins/build/plugins>.
- **`plugin.json` carries one top-level field outside the closed schema: `logo`.** Google
  Antigravity reads a plugin's listing icon only from a top-level `logo` (observed from its CLI
  validator, `agy plugin validate`). The same key under `extensions["com.google.antigravity"]` is
  flagged as unknown, and a `.antigravity-plugin/plugin.json` shadows the root manifest, so neither
  is an option. Spec §5.2 makes an unknown top-level field non-fatal: a conforming client reports
  and ignores it. `pnpm validate` removes exactly this key before the schema check and then checks
  that it is a relative path inside the package, with an image extension Antigravity accepts, naming
  a file that exists. Any other unknown top-level field still fails. Do not add a second exception.
- **`.cursor-plugin/plugin.json` is listing metadata only.** (`.grok-plugin/plugin.json` follows the
  same rules and `pnpm validate` runs the same checks on it.)
  Cursor loads the root `plugin.json` as an Agent Plugin but takes `displayName` and `logo` only
  from this file, and its loader prefers this file when both exist. Keep it to the shared fields
  plus those two: a component path here would point Cursor at different skills or MCP config than
  every other host loads. `pnpm validate` fails when a shared field differs from `plugin.json`, so
  a version bump touches both files. These rules come from Cursor's shipping loader (the plugin
  manifest parser in its agent-exec extension), not its docs.
  **This rule is about the PLUGIN manifest and does not reach inside a skill.** A per-skill
  `agents/openai.yaml` is a different thing at a different level: the Agent Skills spec permits any
  files beyond `SKILL.md`, the file is the documented way to give one skill its own display name,
  blurb, example prompt and declared tool dependencies, and it restates no field that `plugin.json`
  owns. Keep it. `pnpm validate` checks each one, because no other client reads the file and a
  broken one is invisible at install time.
- **The `agents/openai.yaml` checks are among the weakest-sourced rules in `scripts/validate.mjs`.**
  Every other host rule there was read off a shipping loader, except two listing rules on
  `extensions["com.openai"].interface`: the `supportURL` field and the 30-character bound on
  `displayName` and `shortDescription`, both taken from OpenAI's published submission guide
  (<https://developers.openai.com/plugins/deploy/submission>). These come from OpenAI's published
  skill-creator reference and its build-skills docs page, the same class of source the convention
  above warns can disagree with the implementation. The 25-64 character bound on
  `short_description` is documented author guidance, not an observed rejection threshold. Read a
  failure as "outside what the vendor documents", and if you get access to the loader, re-derive
  these from it and say so.
- **Rules in `scripts/validate.mjs` about a host come from that host's source, not its docs.** The
  published plugin docs and the shipping loader disagree in at least three places: the manifest is
  read at the repo root for an Agent Plugins package (no `.codex-plugin/` needed), the bundled MCP
  file key is `mcpServers` and not `mcp_servers`, and the auth policy value is `ON_USE` and not the
  documented `ON_FIRST_USE`, which fails deserialisation of the whole marketplace file. When adding
  a check, cite the file you read it from and add a self-test case, because almost everything these
  hosts reject they reject silently: a dropped field warns in a log we never see.
- **Bugs found but not fixed go in `tasks/bugs.md`** with location, reproduction, what is wrong,
  candidate fixes and any workaround in place. A fixed entry is deleted, never struck through.
- **Everything you write here is public. See "Public repo" above before every commit and every pull
  request.**

## Branches and releases

Branch model and commit format are in the README's Contributing section; this covers only what it
does not. Releases are plain semver tags with **no `v` prefix**, cut by an admin from the
`develop` -> `main` merge, and `plugin.json` `version` is bumped in the same PR, since clients use it
for update checks and cache freshness.

## Source-of-truth references

- `docs/agent-plugin.md` in the traveler.md server repository — why this package exists, its design decisions,
  the open decisions, and the production verification behind `mcp.json`.
- <https://agent-plugins.org/specification> — the normative Agent Plugins spec.
- <https://agentskills.io/specification> — the normative Agent Skills spec (`SKILL.md` format).
- <https://docs.traveler.md/mcp> — the public MCP docs.
