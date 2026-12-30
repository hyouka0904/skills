# Glossary records

`add` and `change` read a JSON list of concepts. One concept is one person, place or thing, and `forms` holds each way the source writes it.

```json
[
  {
    "id": "arin-velt",
    "type": "person",
    "forms": [
      {
        "source": "アリン・ヴェルト",
        "target": "亞琳・維爾特",
        "evidence": [{"chapter": 1, "source": "アリン・ヴェルトは剣を抜いた。"}]
      },
      {
        "source": "アリン",
        "target": "亞琳",
        "variants": [{"target": "小琳", "when": "her brother teases her"}],
        "evidence": [{"chapter": 1, "source": "「アリン、下がれ」"}]
      }
    ],
    "person": [
      {
        "gender": "female",
        "self": "わたし => 我",
        "voice": "short, blunt sentences",
        "evidence": [{"chapter": 1, "source": "彼女は短く答えた。"}]
      }
    ],
    "addresses": [
      {
        "to": "doran-velt",
        "source": "兄さん",
        "target": "哥",
        "evidence": [{"chapter": 1, "source": "「兄さん、先に行って」"}]
      }
    ]
  }
]
```

| Field | Meaning |
|---|---|
| `id` | The full name in Latin letters. Reuse the id that `scan` or `list` shows |
| `type` | `person`, `place`, `organization`, `skill`, `item`, `title` or `other` |
| `forms` | One entry for each full name, short name, nickname, title or spelling. Put the main form first |
| `reading` | Reading from ruby or the text |
| `variants` | Other correct renderings, each with `when` |
| `forbidden` | Renderings that must not appear |
| `exclude` | Longer source strings that contain the form but mean something else, such as `精神` for `神` |
| `note` | The meaning, or what the translator must know |
| `from` | First chapter where the record is true. The default is the chapter of the first quote |
| `evidence` | `chapter` and an exact `source` sentence that contains the form. An official record also needs the `target` sentence |
| `always` | `true` on a concept puts it in every brief. Use it for a narrator who is seldom named |
| `homonym` | `true` on a concept allows a source string that another concept already has |

Rules:

- State a gender only when the text states it, and quote that sentence. Otherwise leave it out, which means unknown. A name, a job or a way of speaking is not a statement.
- For a reveal, a rename or a changed relationship, set `from` to the chapter where it happens. Earlier briefs then stay free of it. If the source string stays the same and its rendering changes, use `change` with the new `from`.
- The command sets the status: `--status tentative`, `official` or `user`. A record never gives way to a lower status, in that order. Only the user's own decision is `user`.
- `add` refuses a different rendering for a recorded form. `change` replaces it.
- To delete a wrong record, edit `glossary.json`.
