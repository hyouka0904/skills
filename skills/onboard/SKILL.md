---
name: "onboard"
description: "Create or update a project's CLAUDE.md / AGENTS.md from my standard rules (Git commit guidelines, task handoff, documentation maintenance), and build a modular docs/ developer documentation system. Use when asked to onboard a repository, to create, init, set up or update CLAUDE.md or AGENTS.md (user-level or project-level), or to set up or build developer documentation."
---

# Onboard a project with the standard agent rules

| Section | Target file |
|---|---|
| Git Commit Guidelines | `CLAUDE.md` |
| Task Handoff | `CLAUDE.md` |
| Documentation Maintenance | `AGENTS.md` (project-level only) |

## Modes

- **Rules only** (default for "create/init/set up/update CLAUDE.md"): write the template sections. Follow Steps.
- **Documentation system** (when asked to onboard a repository, or to set up or build developer documentation): do the full task in [references/docs-bootstrap.md](references/docs-bootstrap.md), then follow Steps.

## Steps

1. Decide the target location.
   - User-level (all projects): `~/.claude/CLAUDE.md`. Only the `CLAUDE.md` sections apply.
   - Project-level (shared): `./CLAUDE.md` and `./AGENTS.md` at the repo root.
   - If the request does not say which, use user-level for rules-only mode and project-level for documentation-system mode. A request about "the project" or "this repo" means project-level. Ask only if it stays ambiguous.
2. For each target file:
   - If it does not exist, create it with its template sections.
   - If it exists, read it first and never overwrite it wholesale. Add the missing sections.
   - If a section with the same heading differs from the template, or a legacy section (below) is present, show the difference and ask before changing it. Keep any project-specific rules in it.
3. When a project-level `AGENTS.md` is written, the project `CLAUDE.md` must contain the line `@AGENTS.md`. Add it if missing (create `CLAUDE.md` if needed).
4. Keep the files short. Add no explanations, examples or sections that are not in the templates.
5. Print the final content of each written file and state the full paths.
6. Commit and push automatically only on a working branch (feature/topic branch).
   - Stage only the files this skill wrote. Follow the Git Commit Guidelines and never bypass Git hooks.
   - On main, master, another default/protected branch, or a detached HEAD, do not run `git add`, `git commit` or `git push`. Say that the files were written but not committed, and why.
   - If the target is `~/.claude/CLAUDE.md`, skip Git.

## Legacy sections

These came from the previous version of this skill. The templates replace them.

| Legacy heading | File | Replaced by |
|---|---|---|
| Handoff Notes | `CLAUDE.md` | Task Handoff |
| Documentation Maintenance (Chinese) | `AGENTS.md` | Documentation Maintenance |
| Documentation Responsibilities | `AGENTS.md` | Documentation Maintenance |
| Definition of Done | `AGENTS.md` | Documentation Maintenance |

## Template sections

### Git Commit Guidelines

Target: `CLAUDE.md`

```markdown
## Git Commit Guidelines

### Format
Follow Conventional Commits 1.0.0: `<type>(<scope>): <description>` (scope optional).

Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert.

### Message rules
- Write in English, imperative mood, lowercase type and scope.
- Subject ≤ 72 chars, no trailing period.
- Describe the actual change, not the task request. Avoid vague subjects like "update" or "fix bug".
- Add a body when the motivation or details are not obvious. Separate subject, body, and footer with blank lines.
- Mark breaking changes with `!` and a `BREAKING CHANGE:` footer.
- Never fabricate issue references or test results.

### Workflow
- Check `git status` and `git diff` before staging; review staged changes before committing.
- One logical change per commit; split unrelated changes.
- Never commit unrelated user modifications, secrets, credentials, or temp files.
- Run relevant tests before committing. Never bypass Git hooks.
- Never amend, rebase, or force-push without explicit permission.
- Pushing to a remote is allowed directly on working branches (feature/topic branches). Never push directly to main, master, or other default/protected branches without explicit permission.
```

### Task Handoff

Target: `CLAUDE.md`

```markdown
## Task Handoff

- Read `HANDOFF.md` at the start of each task and update it after significant progress or blockers.
- Maintain a current snapshot covering objectives, progress, unresolved issues, constraints, important decisions, verification status, and next steps.
- Include reproduction steps, errors, and investigation details for unresolved failures.
- Replace outdated information. Do not accumulate historical logs or session entries.
- Document features and implementation details in the appropriate project documentation.
- Ensure another session can continue without reading previous conversations.
- Ask before removing information whose relevance is unclear.
- Finalize and commit `HANDOFF.md` alongside related changes.
- Do not modify it after committing merely to record Git results. Report those in chat.
- Check `git status` before finishing and preserve unrelated user changes.
```

### Documentation Maintenance

Target: `AGENTS.md`

```markdown
## Documentation Maintenance

### Responsibilities
| File | Holds |
|---|---|
| `README.md` | Project introduction, quick start, documentation entry point |
| `docs/DEVELOPMENT.md` | Tech overview, directory map, feature-to-doc table, reading order |
| `docs/architecture.md` | Modules, dependencies, data flow |
| `docs/features/*.md` | One major feature or module each |
| `docs/guides/*.md` | Setup, commands, testing, data/update procedures |
| `docs/design/decisions.md` | Key decisions: context, rationale, alternatives, trade-offs |
| `HANDOFF.md` | Current progress and handoff notes only |

Link to other docs instead of duplicating them.

### When code changes
- Update the matching feature doc when a feature is added or changed; remove stale content and links when one is removed.
- Update interface descriptions and examples when a public API, parameter, return value or data format changes.
- Update `architecture.md` when dependencies, flows or architecture change.
- Update the `DEVELOPMENT.md` index and links when docs are added, moved, renamed or deleted.
- Record significant technical decisions in `decisions.md`.

### Quality
- Base every statement on actual code. Mark unimplemented or unverified behavior as such.
- Keep examples matching the current API, and run them where possible.
- Do not rewrite unrelated docs. Keep language, naming and format consistent.

### Definition of done
- Tests are added or updated as needed and have been run.
- Affected docs are updated in the same task and pull request, and match the code.
- If no doc needs a change, say why in the report.
- State what could not be verified. Never claim verification you didn't run.
- `HANDOFF.md` is updated and changes are committed following the Git rules.
```
