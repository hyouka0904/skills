## Building a Developer Documentation System

1. **Survey first.** Read the repo structure, source modules, public APIs, data formats, configs, tests and existing docs. Base every statement on actual code; never describe unimplemented behavior.

2. **Structure under `docs/`:**
   - `DEVELOPMENT.md`: entry point with a tech overview, directory map, feature-to-doc table and reading order.
   - `architecture.md`: modules, dependencies and data flow (use Mermaid for flows).
   - `features/*.md`: one file per major feature or module. Not one giant file, and not one file per function.
   - `guides/*.md`: setup, commands, testing, data/update procedures.
   - `design/decisions.md`: key decisions with context, rationale, alternatives and trade-offs.

3. **Each feature doc covers what applies:** purpose, source locations, key functions/types, data structures, rules or algorithm, edge cases, tests, known limits and links to related docs. Skip sections that don't apply.

4. **Keep responsibilities separate.** Progress and handoff notes stay in `HANDOFF.md`. Link to other docs instead of duplicating them. Move decisions out of handoff notes into `decisions.md`.

5. **Be honest about gaps.** State missing tests, unversioned scripts and anything unverified. Never claim verification you didn't run.

6. **Wire it up.** Add a "Developer Documentation" link in `README.md`. Put the maintenance rules in `AGENTS.md` (the Documentation Maintenance template in [SKILL.md](../SKILL.md)), and make sure `CLAUDE.md` contains `@AGENTS.md`.

7. **Verify before committing:**
   - Every relative link resolves.
   - Every cited path, function and constant exists.
   - Existing tests still pass.
   - Source code and public APIs are unchanged.

8. **Report:** the doc tree, files added or changed, the feature-to-doc mapping, verification results and open issues.
