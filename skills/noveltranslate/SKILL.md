---
name: "noveltranslate"
description: "Translate a long novel chapter by chapter with a persistent glossary, so names, coined terms and forms of address stay consistent and each chapter's input stays small. Use when asked to translate a novel, web novel or light novel or to continue one, to build a glossary from an official translation, or to change how a name or term is translated in chapters already done. 翻譯小說、繼續翻下一章、建立或修改譯名庫。"
---

# Translate a novel chapter by chapter

All state is in the novel's own project folder: settings, chapters, glossary and summaries. Keep that folder outside the skills repository.

Run `scripts/novel.py` from this skill's folder with Python 3 (`python` on Windows) and pass `--project <folder>` before the command. `--help` lists the commands. The glossary grows large: query it with `list --text` instead of reading `glossary.json`.

## Start

Run `status`.

- No project yet: follow [references/setup.md](references/setup.md) to ask for the settings and import the chapters.
- An official translation covers some chapters and is not in the glossary yet: follow [references/official.md](references/official.md) before you translate.
- The user wants a rendering changed: follow Change a rendering.
- Otherwise: do the steps below for the next chapter, or for each chapter asked for, one at a time and in order.

## Translate chapter N

Use a fresh subagent for step 1 and another for step 4. Give each one only the prompt shown, with absolute paths. You handle proposals and check results, and leave the chapter text to the subagents.

1. **Extract.** Prompt: "Read `<skill>/references/records.md`. Run `scan N` with `<script and project>`, then read `source/NNNN.txt`. Write to `work/NNNN.terms.json` a proposal for every name, coined term, title and recurring expression that the scan does not list, and every new fact about a person or how one person addresses another. Follow these settings: `<style, names and honorifics>`. Reply with one line for each proposal: source, rendering, reason."
2. **Decide.** Compare each proposal with related terms (`list --text`) and fix the file where needed. If `new_terms` is `each-chapter`, show the proposals to the user and wait for their decision.
3. **Record.** Run `add work/NNNN.terms.json --status user` for what the user approved, or `--status tentative` for what you decided. Settle every `REFUSED` line before you go on. The recorded rendering wins, unless the user decides to change it.
4. **Translate.** Run `brief N`, then use this prompt: "Read `work/NNNN.brief.md` and follow it." The brief holds only the terms found in this chapter, the previous summary and the end of the previous translation.
5. **Check.** Run `check N` yourself. The chapter is done when no `ERROR` is left. Give real errors to a fresh subagent with the brief, the translation and the check output. An error can also come from the glossary: a short term that matches inside an unrelated word needs `exclude`, and a legitimate other rendering needs `variants`.
6. **Close.** If the translator reported missing terms, record them as in steps 1 to 3 and run `check N` again. Then report the new terms and the open warnings to the user.

If `new_terms` is `batch`, show the user `list --status tentative` at the end of the session. Run `confirm <ids>` for the ones they approve.

Without subagents, do one chapter per session: extract and record in one session, then translate from the brief in a new one.

## Change a rendering

1. Write the new record as in [references/records.md](references/records.md) and run `change <file> --status user`. The old rendering becomes forbidden, and the script lists every translated chapter with the term and the lines with old renderings.
2. Read each listed line and its context, and edit it there. The same characters can belong to another term, and the sentence around the term may need to change too. For a changed fact about a person or a form of address, read the listed chapters for pronouns and tone.
3. Run `affected <id>` until it lists no old rendering that should go, then `check` on each edited chapter.
