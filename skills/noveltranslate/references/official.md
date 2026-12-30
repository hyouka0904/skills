# Build the glossary from an official translation

1. Import the official translation with `import <files> --to official --docs ... --start N`. Chapter N in `official/` must be the same chapter as N in `source/`. Compare the first and last paragraph of the first, middle and last chapter.
2. Give each chapter to a fresh subagent. Prompt: "Read `<skill>/references/records.md` and run `scan N` with `<script and project>`. Read `source/NNNN.txt` and `official/NNNN.txt`, and align them paragraph by paragraph. Write to `work/NNNN.official.json` a record for every name, coined term, title, form of address and stated fact about a person. Take each rendering from the official text only. Each record needs evidence with the aligned source and target sentences, copied exactly. Reply with the number of records and the paragraphs you could not align."
3. Run `add` once with all the files and `--status official`. The script checks that each quote is in its chapter. Fix a refused quote from the chapter text.
4. A term with several official renderings is refused, and the script lists each rendering with its count in the official chapters. Read the places where they differ, then show the renderings and counts to the user:
   - The rendering depends on context: record one, with the others as `variants`.
   - The official text is inconsistent: the user picks one. Record it with `--status user` and the others as `forbidden`.
   - The source text means two things: record two concepts with `homonym`.
5. Compare the new concepts in `list --status official`. Subagents can choose different ids for one concept, or one id for two. Correct those in `glossary.json`.
6. For the last official chapter N, have a subagent write the story so far to `summary/NNNN.md`, within `summary_max_chars`. The next brief needs it.
