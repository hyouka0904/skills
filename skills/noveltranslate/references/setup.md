# Set up a novel

1. Read the opening of the source, so that you can offer real examples from it.
2. Ask the user for every setting below. Suggest a default for each, and wait for the answers.

   | Option of `init` | Question |
   |---|---|
   | `--source-language`, `--target-language` | Which languages, including the regional variant, such as Traditional Chinese (Taiwan) |
   | `--style` | Tone, register, punctuation and how closely to follow the source |
   | `--names` | Transliterate or translate the meaning, for people, places and coined terms |
   | `--honorifics` | Keep, adapt or drop them |
   | `--new-terms` | `each-chapter`: the user approves new terms before each translation. `batch`: they stay tentative and the user reviews them later |

3. Run `init` with the answers. They are saved in `noveltranslate.json`. If the user changes one later, edit that file.
4. Run `import <files>`. It lists the documents and writes nothing. Leave out covers, contents pages and advertisements, then run it again with `--docs`: `3-9` makes one chapter from each document, and `10+11` joins two into one. If one document holds many chapters, pass `--split` with a regular expression for the chapter headings.
5. Compare the first and last imported files with the original. Chapters are `source/NNNN.txt`, one paragraph per line.

Ruby from EPUB and HTML, and Aozora ruby in text files, is stored as `｜base《reading》`. It often shows a coined term or a double meaning.
