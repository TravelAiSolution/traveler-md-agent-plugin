# Traveler.md Agent Plugin

An [Agent Plugins v1.0.0](https://agent-plugins.org/specification) package that connects an agent to a traveler's own **Traveler.md** profile and **Trip.md** trip plans, and teaches it how to write them correctly.

Maintained by [Traveler.md](https://traveler.md). Licensed under the [MIT License](LICENSE).

## What it gives an agent

**Traveler.md** is a travel memory the traveler owns rather than any one app: how they like to fly, where they like to stay, who they usually travel with. **Trip.md** is the plan for a single trip. Both live behind one MCP server, and both belong to the traveler, who authorizes access once and can revoke it at any time.

Install this package and an agent can:

- Recall a traveler's durable preferences instead of asking for them again every session.
- Record a new preference in the right place, so it survives into the next trip and the next agent.
- Create, find, update and archive trips, with the trip detail kept out of the durable profile.
- Recover correctly when a write collides with another agent writing the same section.

Eight tools cover it: `read_profile`, `create_profile`, `update_profile`, `create_trip`, `read_trip`, `update_trip`, `list_trips` and `archive_trip`.

### Scope: travel memory only

This package connects your agent to a **memory**. The server stores and returns what the traveler has recorded. It has no inventory, no prices, no availability and no recommendation engine. It never returns a shortlist of hotels or a flight to book.

Your agent still does the recommending. Reading the profile changes what that recommendation is based on. "Where should we stay in Lisbon?" is still your agent's question to answer. After a read, it can answer with the neighborhood this traveler likes, the room they need, the budget they actually spend, and the fact that they are traveling with a toddler this year, so they never have to re-explain any of it.

An agent that treats the server as a booking tool fails in one of two ways. It waits for a shortlist that never arrives, or it skips the server on the question the profile was written to answer.

## Install

### The whole package

Agent Plugins v1 deliberately defines no install mechanism, distribution protocol, or registry. Each client owns its own install path, so follow your client's instructions for adding a local or Git-hosted Agent Plugin and point it at this repository. That path installs the skill as well as the server.

Codex and ChatGPT read Agent Plugins directly, and this repository doubles as a single-plugin marketplace, so they install it from the Git URL:

```bash
codex plugin marketplace add https://github.com/TravelAiSolution/traveler-md-agent-plugin
codex plugin add traveler-md@travelai
```

The first command registers the marketplace this repository declares, named `travelai`. The second installs the one plugin in it. The traveler is asked to authorize on first use rather than at install time.

The host reads the manifest at the repository root and finds the rest by convention: `skills/` and `mcp.json` are already where it looks, so there is no second manifest to keep in step. The host cannot infer how the plugin appears in an install listing, or which skill to offer for setup. That metadata and that pointer live under `extensions["com.openai"]` in `plugin.json`. See [Portability across clients](#portability-across-clients).

Cursor reads this package as well. It finds `skills/` and `mcp.json` the same way, and it takes the display name and logo for its listing from `.cursor-plugin/plugin.json`.

Grok Build reads its manifest from `.grok-plugin/plugin.json` and its MCP server only from `.mcp.json`. It ignores an `mcpServers` field in the manifest. `.mcp.json` is a byte copy of `mcp.json`, and `pnpm validate` fails if the two differ.

### The MCP server on its own

If your client does not read Agent Plugins yet, connect the server directly. One click:

[![Add to Claude](https://img.shields.io/badge/Add%20to-Claude-D97757?style=for-the-badge)](https://claude.ai/directory/connectors/traveler-md)
[![Add to Cursor](https://img.shields.io/badge/Add%20to-Cursor-1A1A1A?style=for-the-badge)](https://cursor.com/install-mcp?name=travelermd&config=eyJ1cmwiOiJodHRwczovL21jcC50cmF2ZWxlci5tZC9tY3AifQ%3D%3D)
[![Add to VS Code](https://img.shields.io/badge/Add%20to-VS%20Code-0098FF?style=for-the-badge)](https://vscode.dev/redirect/mcp/install?name=travelermd&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmcp.traveler.md%2Fmcp%22%7D)

Or one command:

```bash
claude mcp add --transport http travelermd https://mcp.traveler.md/mcp   # Claude Code
codex mcp add travelermd --url https://mcp.traveler.md/mcp               # Codex
```

Any other client that speaks remote MCP takes the URL directly:

```json
{
  "mcpServers": {
    "travelermd": {
      "url": "https://mcp.traveler.md/mcp"
    }
  }
}
```

This path gives the agent the tools without the skill. The next section explains what the skill adds. Per-client walkthroughs for Claude, Claude Code, Cursor, Codex, ChatGPT, Gemini and others are at <https://docs.traveler.md/mcp>.

There are no credentials to configure on either path. The package names the endpoint and nothing else: the traveler authorizes once through OAuth in their browser, and the client discovers the authorization server from the endpoint's [protected-resource metadata](https://datatracker.ietf.org/doc/html/rfc9728).

### Add this to your instruction file

Add a standing instruction so your agent reads the profile before it answers a travel question. Asked "where should we stay in Lisbon", a model usually answers from the conversation and leaves the profile unread.

If your client reads a project or global instruction file, paste this into it.

```markdown
## Travel

Before recommending, shortlisting, planning or booking anything travel-related, read my
traveler.md profile with `read_profile`, and check `list_trips` for an existing trip
before starting a new one. Record lasting preferences with `update_profile` and
trip-specific detail with `update_trip`.
```

The file to put it in depends on the client: `CLAUDE.md` for Claude Code, `AGENTS.md` for Codex and others that follow that convention, a project rule for Cursor. Clients that read Agent Skills pick this up from the skill instead and need no manual step.

## What is in the package

```text
.
├── plugin.json                       # Portable manifest
├── mcp.json                          # One streamable-http server: mcp.traveler.md
├── .mcp.json                         # Byte copy of mcp.json, for Grok Build
├── skills/
│   ├── travelermd/                   # The mechanics. Every other skill defers to this one
│   │   ├── SKILL.md                  # Read before you advise, the read-before-write loop, the five rules
│   │   └── references/
│   │       ├── tools.md              # All 8 tools, exact argument and response shapes
│   │       ├── profile-sections.md   # traveler.md sections, caps, profile-vs-trip
│   │       ├── trip-sections.md      # trip.md sections, caps, status lifecycle
│   │       └── errors.md             # Every error code and its recovery
│   │                                 # (each workflow skill below also carries
│   │                                 #  agents/openai.yaml: display name, blurb,
│   │                                 #  example prompt, declared MCP dependency)
│   ├── traveler-onboarding/          # Set up or deepen a profile, recover known trips
│   ├── add-trip/                     # Assemble a trip from context and connected sources
│   ├── trip-interview/               # Fill a sparse trip, one adaptive question at a time
│   ├── trip-organizer/               # Deduplicate and re-file a messy trip
│   ├── trip-readiness-check/         # Pre-departure gaps, deadlines and unresolved items
│   └── post-trip-review/             # Debrief a finished trip, promote durable lessons
├── assets/                           # Brand marks for the install listing
├── .agents/plugins/
│   └── marketplace.json              # Makes this repo installable from its Git URL
├── .cursor-plugin/
│   └── plugin.json                   # Cursor listing: display name and logo
├── .grok-plugin/
│   └── plugin.json                   # Grok Build manifest
└── scripts/                          # Validation tooling and the OpenAI ZIP packer, not part of the plugin
```

Agent Plugins v1 defines two portable component types, and this package ships both:

- **One MCP server.** `https://mcp.traveler.md/mcp`, Streamable HTTP.
- **Seven skills.** `travelermd` is the mechanics: the server's tool schemas describe the arguments, and this skill covers the operational rules those schemas leave out. Writes replace a section wholesale, every update needs a version hash from a fresh read, and a misspelled argument name produces a successful-looking no-op.

  The other six are workflows, one per job a traveler actually asks for: `traveler-onboarding`, `add-trip`, `trip-interview`, `trip-organizer`, `trip-readiness-check`, `post-trip-review`. Each covers when to ask a question rather than write, which record a fact belongs in, and where its own workflow can lose data. None of them restate a section name, a cap or a status; they defer to `travelermd` for all of it, so there is one place to correct when the server moves.

`scripts/` is not a plugin component. Agent Plugins v1 defines exactly two component types, skills
and MCP servers, and a client reads only `plugin.json`, `skills/` and `mcp.json`. Everything else
here is repo tooling and is invisible to the clients that install this package. `.agents/plugins/`
is distribution. It tells a host where to find the plugin, and it is not installed with the plugin.
`.cursor-plugin/plugin.json` is listing metadata for Cursor. `.grok-plugin/plugin.json` is the manifest
Grok Build reads. Neither declares components.

## Why the skill ships alongside the server

Connecting the server takes one line of configuration. Using it correctly is harder. These mistakes are common:

- Writing without a fresh `expected_version_hash`, then blind-retrying the same stale hash on the resulting conflict, which overwrites whatever the other writer put in those sections.
- Sending only a new sentence for a section, which deletes everything else in it.
- Sending a section as `[]`, which erases it. The server refuses this without an explicit `allow_clear_sections`, and the skill says why the flag is not something to set pre-emptively.
- Exceeding a per-section sentence cap.
- Writing trip specifics into the durable profile, which pollutes every later trip.
- Omitting required profile sections or confusing optional trip sections with the trip envelope.
- Reading an empty `list_trips` page that still carries a `next_cursor` as "no such trip", when it means "nothing on this page".

The skill documents each of these. It ships in the same package as the server config, so an agent has the rules before its first write.

## Portability across clients

`plugin.json`'s top-level schema is closed: only `$schema`, `name`, `version`, `description`, `author`, `homepage`, `repository`, `license`, `keywords` and `extensions` are permitted. This package adds one more field, `logo`, which points at `assets/icon.png`. Google Antigravity reads the icon for its plugin listing only from that top-level field, not from an `extensions` namespace. `CLAUDE.md` explains why `pnpm validate` accepts it. Hooks, agents, commands and similar features are not portable v1 components. If a client needs them, they belong under a reverse-domain namespace that client owns, either as an `extensions` object in the manifest or as a top-level `com.vendor.client/` directory.

This package uses exactly one such namespace, `extensions["com.openai"]`. It holds two things. The first is how the plugin appears in an install listing: display name, category, listing copy, starter prompts, brand colour, the marks in `assets/` and the links to the privacy policy, the terms and the support page. The second is `onboardingSkill`, a pointer to `skills/traveler-onboarding/SKILL.md`, which an OpenAI host can offer as a setup skill after install. That skill is one every client already loads from `skills/`, so the pointer adds no skill and no MCP configuration that other clients do not get. Every other conforming client ignores the namespace, and no portable component is declared there. The namespace also accepts `apps` and `hooks`, and this package declares neither, because either would make what the plugin does depend on which client installed it.

The marks in `assets/` are the Traveler.md logo and icon. The MIT licence covers the contents of this repository as a work, and it is not a licence to use TravelAI's names or logos.

That namespace is also why there is no `.codex-plugin/plugin.json`. An OpenAI host will read either one and prefers the `extensions` entry when both exist, so a second manifest would only restate `name` and `version` with nothing keeping the two in step.

Cursor is the exception. It loads the root `plugin.json` as an Agent Plugin, but it reads a display name and a logo only from `.cursor-plugin/plugin.json`, and it reads no `extensions` namespace. So this package carries an extra manifest for Cursor. It adds `displayName` and `logo`, declares no components, and `pnpm validate` fails if any field it shares with `plugin.json` differs. Cursor ignores the `type` field in `mcp.json`, and it treats any server with a `url` as Streamable HTTP. So one `mcp.json` serves every client.

## Working on this repo

This package is content. There is no build step, apart from the optional OpenAI directory ZIP below. You need Node 24 and pnpm 11.9.0. `.nvmrc` pins
Node 24, and `engines` in `package.json` requires `>=24 <25`. `engine-strict` in `.npmrc` makes
`pnpm install` fail on any other Node version. Run `corepack enable` once to get the pnpm version
that `packageManager` pins.

```bash
pnpm install
pnpm test           # all three suites below, in order

pnpm validate       # spec conformance
pnpm self-test      # proves both checkers catch what they claim to
pnpm check-drift    # skill vs the live MCP server
```

The lint and format commands, and what each one is for, are in `CLAUDE.md`.

| Suite              | What it proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm validate`    | `plugin.json` and `mcp.json` satisfy the published 1.0.0 schemas (both closed, so an unknown field fails, except the top-level `logo` that Antigravity reads, which must name an image file inside the package), plus the semantic rules the schemas cannot express: cross-file version match, HTTPS and no-credentials-in-headers, skill discovery, Agent Skills frontmatter, working relative links, path containment. It also covers the rules an OpenAI host enforces on `extensions["com.openai"]` and on `.agents/plugins/marketplace.json`, taken from that host's implementation rather than its documentation, because the two diverge. It checks that `.cursor-plugin/plugin.json` and `.grok-plugin/plugin.json` match `plugin.json` on every shared field, and that `.mcp.json` is a byte copy of `mcp.json`. |
| `pnpm self-test`   | The checkers reject what they claim to. Injects one deliberate fault at a time, against `validate` and `check-drift` both, and asserts each is caught **by its intended check**, so a fault cannot be masked by an unrelated failure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm check-drift` | The skill's section names, sentence caps, trip statuses, pagination limits and private-section flags still match what the MCP server advertises.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

### The OpenAI plugin directory ZIP

```bash
pnpm pack:openai    # writes dist/traveler-md-openai-<version>.zip
```

The OpenAI plugin directory takes a ZIP, and it requires `extensions["com.openai"].auth` on the remote MCP server entry in that ZIP's `mcp.json`. The committed `mcp.json` cannot carry the block: the Agent Plugins 1.0.0 server entry is a closed schema, and spec §7.2.1 makes a conforming client skip a server entry with an unknown field. So `scripts/pack-openai.mjs` adds the block when it builds the ZIP, and only the ZIP carries it.

The block declares OAuth with a client ID metadata document (`client.mode` is `cimd`), so the ZIP holds no client ID and no secret. Its two endpoints are the `authorization_endpoint` and `token_endpoint` from the authorization server's published metadata at `https://connect.traveler.md/.well-known/oauth-authorization-server`. Update the constant in the script if that metadata changes.

The ZIP contains only `plugin.json` (unchanged), `mcp.json` (with the block), `skills/`, `assets/`, `LICENSE` and `README.md`, at the archive root. Before it writes anything, the script checks that the auth block is complete for its mode, that every URL is HTTPS, that no secret-shaped key or value is present, that there is exactly one server and no headers, that no app or hook file is packed, and that no dotfile is packed. `pnpm validate` runs the same checks except the dotfile check, so `pnpm test` covers them without building the ZIP, and an untracked `.DS_Store` does not fail it. OpenAI's rules are at <https://developers.openai.com/plugins/deploy/submission> and <https://developers.openai.com/plugins/build/plugins>.

The two Agent Plugins schemas are vendored under `scripts/schemas/1.0.0/`, fetched from their canonical URLs. Spec §10.1 forbids reassigning a published schema identifier to different contents, which is what makes vendoring safe. Clients are separately forbidden from fetching schemas at load time; validating in CI is fine.

## Keeping the skill accurate

The skill states argument names, section names, caps, status values and error codes explicitly. Those statements make the skill useful. They also go stale when the server changes, so this package is updated in the same change as the server.

`scripts/fixtures/live-surface.json` is a pinned snapshot of the section caps, scopes and enums the
server advertises, generated by reading the server's own schema definitions rather than by hand.
`check-drift` compares the skill against it, so a claim that has drifted fails CI instead of quietly
misinforming an agent.

Regenerating that snapshot reads the Traveler.md server's schema definitions directly, so it is a
maintainer task and the command lives with the server rather than here. If you spot a claim in the
skill that the live server no longer honours, open an issue with what you observed and we will
refresh the fixture. A refresh that makes `check-drift` fail is the signal that the skill's prose
needs updating too, alongside the fixture.

Bump `plugin.json` `version` on any content change: clients use it for update checks and cache
freshness.

The skill also documents behavior beyond the section tables: strict argument validation, section-only change reports, structured trip events, and safe handling of private identifiers. Verify these claims against the tool schemas and observed responses when updating the plugin.

## Contributing

Issues and pull requests are welcome.

Coding agents working on this repo should read `CLAUDE.md` first. It is the agent guide.

`main` is the release branch and `develop` is integration; open pull requests against `develop`.
Branch prefixes are `feat/`, `fix/`, `chore/`, `ci/`, `docs/`, `refactor/`, `test/`, and commit
subjects are conventional commits, lowercase.

Before opening a PR, run the gates CI runs: `pnpm format:check`, `pnpm lint:ci`, `pnpm test` and
`pnpm audit --audit-level=high`.
If your change touches anything the skill asserts about the MCP server, say in the PR what you
verified it against. A claim you cannot verify is better left out than guessed at, because an agent
will act on it against a real traveler's data.

## License

[MIT](LICENSE). Copyright (c) 2026 TravelAI Solutions Inc.

You are free to fork, adapt and redistribute this package. The licence covers the contents of this
repository and grants no rights in the Traveler.md or TravelAI names, logos or other marks, so
please do not present a fork in a way that implies Traveler.md published or endorsed it.
