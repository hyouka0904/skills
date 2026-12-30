#!/usr/bin/env python3
"""Keep the state of a novel translation in files: chapters, glossary, briefs and checks."""

import argparse
import copy
import json
import os
import posixpath
import re
import sys
import zipfile
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree

SETTINGS = "noveltranslate.json"
GLOSSARY = "glossary.json"
FOLDERS = ("source", "translation", "official", "summary", "work")
RANK = {"tentative": 0, "official": 1, "user": 2}
TYPES = ("person", "place", "organization", "skill", "item", "title", "other")
GENDERS = ("unknown", "male", "female", "other")
CONCEPT_KEYS = {"id", "type", "always", "homonym", "forms", "person", "addresses"}
FORM_KEYS = {"source", "reading", "target", "variants", "forbidden", "exclude", "note", "from",
             "evidence"}
ADDRESS_KEYS = {"to", "source", "target", "variants", "forbidden", "note", "from", "evidence"}
PERSON_FIELDS = ("gender", "self", "voice", "note")
RUBY = re.compile(r"｜([^｜《》\n]+)《([^《》\n]+)》")
BARE_RUBY = re.compile(r"(?<![｜\u3400-\u9fff々〆ヶ])([\u3400-\u9fff々〆ヶ]+)《([ぁ-ゖァ-ヺー・]+)》")
LETTER = r"[0-9A-Za-z\u00c0-\u052f]"


# Files

def load(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise SystemExit(f"{path} not found")
    except json.JSONDecodeError as error:
        raise SystemExit(f"{path}: invalid JSON: {error}")


def save(path, data):
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def chapter_path(root, folder, number):
    return root / folder / f"{number:04d}{'.md' if folder == 'summary' else '.txt'}"


def read_chapter(root, folder, number):
    path = chapter_path(root, folder, number)
    return path.read_text(encoding="utf-8") if path.is_file() else None


def need_chapter(root, folder, number):
    text = read_chapter(root, folder, number)
    if text is None:
        raise SystemExit(f"{chapter_path(root, folder, number)} not found")
    return text


def chapters(root, folder):
    return sorted(int(p.stem) for p in (root / folder).glob("*") if p.stem.isdecimal())


def plain(text):
    return RUBY.sub(r"\1", text)


# Import

class Text(HTMLParser):
    """Collect the text of an HTML page, with ruby written as ｜base《reading》."""

    BLOCKS = {"p", "div", "br", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "hr", "section",
              "blockquote"}
    HIDDEN = {"script", "style", "head", "rp"}

    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0
        self.ruby = None
        self.reading = False

    def handle_starttag(self, tag, attrs):
        if tag in self.HIDDEN:
            self.hidden += 1
        elif tag == "ruby":
            self.ruby = ["", ""]
        elif tag in ("rt", "rtc"):
            self.reading = True
        elif tag == "rb":
            self.reading = False
        elif tag in ("img", "image"):
            values = dict(attrs)
            name = values.get("alt") or posixpath.basename(
                values.get("src") or values.get("xlink:href") or "")
            self.write(f"［image: {name}］")
        elif tag in self.BLOCKS:
            self.parts.append("\0")

    def handle_startendtag(self, tag, attrs):
        if tag not in self.HIDDEN:
            self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in self.HIDDEN:
            self.hidden = max(0, self.hidden - 1)
        elif tag in ("rt", "rtc"):
            self.reading = False
        elif tag == "ruby" and self.ruby:
            base, reading = ("".join(part.split()) if not re.search(LETTER, part) else part.strip()
                             for part in self.ruby)
            self.ruby = None
            self.reading = False
            self.parts.append(f"｜{base}《{reading}》" if base and reading else base)
        elif tag in self.BLOCKS:
            self.parts.append("\0")

    def handle_data(self, data):
        if not self.hidden:
            self.write(data)

    def write(self, data):
        if self.ruby is None:
            self.parts.append(data)
        else:
            self.ruby[1 if self.reading else 0] += data

    def text(self):
        text = "".join(self.parts)
        cjk = r"[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]"
        text = re.sub(rf"(?<={cjk})[ \t]*[\r\n][ \t\r\n]*(?={cjk})", "", text)
        text = re.sub(r"[ \t\r\n]+", " ", text)
        return "\n".join(line.strip(" ") for line in text.split("\0"))


def html_text(markup):
    parser = Text()
    parser.feed(markup)
    parser.close()
    return parser.text()


def epub_documents(path):
    with zipfile.ZipFile(path) as book:
        container = ElementTree.fromstring(book.read("META-INF/container.xml"))
        package = container.find(".//{*}rootfile").get("full-path")
        root = ElementTree.fromstring(book.read(package))
        items = {item.get("id"): item.get("href") for item in root.iterfind(".//{*}manifest/{*}item")}
        for reference in root.iterfind(".//{*}spine/{*}itemref"):
            name = posixpath.normpath(posixpath.join(
                posixpath.dirname(package), unquote(items[reference.get("idref")])))
            yield name, html_text(book.read(name).decode("utf-8-sig"))


def documents(path, encoding, split):
    suffix = path.suffix.lower()
    if suffix == ".epub":
        found = list(epub_documents(path))
    else:
        text = path.read_text(encoding=encoding)
        found = [(path.name, html_text(text) if suffix in (".html", ".htm", ".xhtml") else text)]
    for name, text in found:
        text = BARE_RUBY.sub(r"｜\1《\2》", text)
        starts = [m.start() for m in re.finditer(split, text, re.MULTILINE)] if split else []
        cuts = [0, *(s for s in starts if s), len(text)]
        for start, end in zip(cuts, cuts[1:]):
            piece = re.sub(r"\n{3,}", "\n\n", text[start:end]).strip("\n ")
            if piece:
                yield name, piece


def import_files(root, args):
    found = [doc for path in args.files for doc in documents(path, args.encoding, args.split)]
    if not args.docs:
        for index, (name, text) in enumerate(found, 1):
            print(f"{index:4} {len(text):7} chars  {name}  {text.splitlines()[0][:40]}")
        print("nothing written; choose chapters with --docs, for example 3-9,10+11 or all")
        return
    groups = []
    for part in ("1-%d" % len(found) if args.docs == "all" else args.docs).split(","):
        if "-" in part:
            first, last = map(int, part.split("-"))
            groups += [[number] for number in range(first, last + 1)]
        else:
            groups.append([int(number) for number in part.split("+")])
    if any(not 1 <= number <= len(found) for group in groups for number in group):
        raise SystemExit(f"--docs is out of range: there are {len(found)} documents")
    first = args.start or max(chapters(root, args.to), default=0) + 1
    targets = [chapter_path(root, args.to, first + offset) for offset in range(len(groups))]
    taken = [str(path) for path in targets if path.exists()]
    if taken:
        raise SystemExit(f"already exists, nothing written: {', '.join(taken)}")
    for path, group in zip(targets, groups):
        path.write_text("\n".join(found[number - 1][1] for number in group) + "\n", encoding="utf-8")
        print(f"wrote {path}")


# Glossary lookups

def in_force(records, number):
    """Return the record with the latest start chapter that is not after this chapter."""
    started = [record for record in records if record["from"] <= number]
    return max(started, key=lambda record: record["from"]) if started else None


def same_key(records, record, keys):
    return [r for r in records if all(r.get(key) == record.get(key) for key in keys)]


def renderings(record):
    return [record["target"], *(variant["target"] for variant in record.get("variants", []))]


def matcher(strings):
    """Match the longest string first. Alphabetic words match only as whole words."""
    def edge(string):
        left = rf"(?<!{LETTER})" if re.match(LETTER, string[0]) else ""
        right = rf"(?!{LETTER})" if re.match(LETTER, string[-1]) else ""
        return left + re.escape(string) + right
    ordered = sorted(set(strings), key=lambda s: (-len(s), s))
    return re.compile("|".join(map(edge, ordered)) if ordered else r"(?!)")


def find(glossary, text, number):
    """Return [(concept, form, count)] for this chapter, and the sources that start later."""
    owners, excluded, later = {}, set(), set()
    for concept in glossary:
        excluded.update(text for form in concept["forms"] for text in form.get("exclude", []))
        for source in dict.fromkeys(form["source"] for form in concept["forms"]):
            form = in_force(same_key(concept["forms"], {"source": source}, ["source"]), number)
            if form:
                owners.setdefault(source, []).append((concept, form))
            else:
                later.add(source)
    counts = Counter(matcher([*owners, *excluded, *later]).findall(plain(text)))
    hits = [(concept, form, counts[source]) for source in owners if counts[source]
            for concept, form in owners[source]]
    return hits, sorted(source for source in later if counts[source] and source not in owners)


def person_facts(concept, number):
    """Return {field: record} with the record that supplies each known fact."""
    facts = {}
    for record in sorted(concept.get("person", []), key=lambda r: r["from"]):
        if record["from"] <= number:
            facts.update({f: record for f in PERSON_FIELDS if record.get(f) not in (None, "", "unknown")})
    return facts


def addresses(concept, number, present):
    found = {}
    for record in concept.get("addresses", []):
        if record["to"] in present:
            key = (record["to"], record["source"])
            found[key] = in_force(same_key(concept["addresses"], record, ["to", "source"]), number)
    return [record for record in found.values() if record]


def describe(record):
    text = f"{record['source']} => {record['target']}"
    if record.get("reading"):
        text += f" | reading: {record['reading']}"
    for variant in record.get("variants", []):
        text += f" | or {variant['target']} when {variant['when']}"
    if record.get("forbidden"):
        text += f" | never: {', '.join(record['forbidden'])}"
    if record.get("note"):
        text += f" | {record['note']}"
    return f"{text} [{record['status']}]"


def term_lines(glossary, hits, number):
    """List the forms in the chapter, and the facts about the people in it."""
    present = {concept["id"] for concept, _, _ in hits}
    present.update(c["id"] for c in glossary if c.get("always"))
    seen = {(concept["id"], form["source"]) for concept, form, _ in hits}
    shared = Counter(form["source"] for _, form, _ in hits)
    lines = []
    for concept in glossary:
        if concept["id"] not in present:
            continue
        lines.append(f"- {concept['id']} ({concept['type']})")
        main = in_force(same_key(concept["forms"], concept["forms"][0], ["source"]), number)
        forms = [form for owner, form, _ in hits if owner is concept]
        if main and (concept["id"], main["source"]) not in seen:
            forms.insert(0, main)
        for form in forms:
            choose = " AMBIGUOUS: choose by meaning" if shared[form["source"]] > 1 else ""
            lines.append(f"  - {describe(form)}{choose}")
        if concept["type"] == "person":
            facts = person_facts(concept, number)
            values = {field: facts[field][field] if field in facts else "unknown"
                      for field in PERSON_FIELDS if field in facts or field == "gender"}
            lines.append("  - " + " | ".join(f"{field}: {value}" for field, value in values.items()))
        for record in addresses(concept, number, present):
            lines.append(f"  - calls {record['to']}: {describe(record)}")
    return lines or ["(none)"]


# Glossary writes

def validate(root, concept):
    """Reject malformed input before it reaches the glossary."""
    if not isinstance(concept, dict) or not concept.get("id"):
        raise ValueError("every concept needs an id")
    unknown = set(concept) - CONCEPT_KEYS
    if unknown:
        raise ValueError(f"unknown keys {sorted(unknown)}")
    if "type" in concept and concept["type"] not in TYPES:
        raise ValueError(f"type must be one of {', '.join(TYPES)}")
    for kind, keys in (("forms", FORM_KEYS), ("addresses", ADDRESS_KEYS),
                       ("person", {*PERSON_FIELDS, "from", "evidence"})):
        for record in concept.get(kind, []):
            unknown = set(record) - keys
            if unknown:
                raise ValueError(f"{kind}: unknown keys {sorted(unknown)}")
            if kind != "person" and not (record.get("source") and record.get("target")):
                raise ValueError(f"{kind}: source and target are required")
            if kind == "addresses" and not record.get("to"):
                raise ValueError("addresses: to is required")
            if kind == "person" and record.get("gender", "unknown") not in GENDERS:
                raise ValueError(f"gender must be one of {', '.join(GENDERS)}")
            if not isinstance(record.get("from", 1), int):
                raise ValueError(f"{kind}: from must be a chapter number")
            if any(not (v.get("target") and v.get("when")) for v in record.get("variants", [])):
                raise ValueError(f"{kind}: a variant needs target and when")
            if any(not isinstance(text, str) or not text
                   for key in ("forbidden", "exclude") for text in record.get(key, [])):
                raise ValueError(f"{kind}: forbidden and exclude hold non-empty strings")
            for quote in record.get("evidence", []):
                if not isinstance(quote.get("chapter"), int) or not quote.get("source"):
                    raise ValueError(f"{kind}: evidence needs chapter and source")


def verify_evidence(root, record, status):
    """Every quote must be in its chapter file, and must contain the term it proves."""
    quotes = record.get("evidence", [])
    if not quotes and status != "user":
        raise ValueError("evidence is required")
    for quote in quotes:
        source = read_chapter(root, "source", quote["chapter"])
        if source is None or plain(quote["source"]) not in plain(source):
            raise ValueError(f"quote is not in source chapter {quote['chapter']}: {quote['source']}")
        if "source" in record and record["source"] not in plain(quote["source"]):
            raise ValueError(f"quote does not contain {record['source']}")
        if status == "official":
            official = read_chapter(root, "official", quote["chapter"])
            if not quote.get("target") or official is None or quote["target"] not in official:
                raise ValueError(f"official quote is not in official chapter {quote['chapter']}")
            if "target" in record and record["target"] not in quote["target"]:
                raise ValueError(f"official quote does not contain {record['target']}")


def union(old, new):
    return old + [item for item in new if item not in old]


def check_rank(old, status):
    if RANK[status] < RANK[old["status"]]:
        raise ValueError(f"{status} cannot replace {old['status']}")


def merge_rendering(records, new, keys, status, change):
    """Add or update a form or an address. Return True if an existing rendering changed."""
    start = new.get("from")
    first = min((quote["chapter"] for quote in new.get("evidence", [])), default=1)
    same = same_key(records, new, keys)
    fresh = {**new, "from": start or first, "status": status}
    if not same:
        records.append(fresh)
        return False
    if change:
        old = max(same, key=lambda r: r["from"]) if start is None else next(
            (r for r in same if r["from"] == start), None)
        if old is None:
            check_rank(in_force(same, start) or min(same, key=lambda r: r["from"]), status)
            records.append(fresh)
            return True
        check_rank(old, status)
        previous = old["target"]
        evidence = union(old.get("evidence", []), new.get("evidence", []))
        old.update(fresh, **{"from": old["from"], "evidence": evidence})
        if previous != old["target"] and "forbidden" not in new:
            old["forbidden"] = union(old.get("forbidden", []), [previous])
        old["forbidden"] = [t for t in old.get("forbidden", []) if t not in renderings(old)]
        return True
    old = in_force(same, start or first) or min(same, key=lambda r: r["from"])
    if old["target"] != new["target"]:
        raise ValueError(f"{new['source']} is already {old['target']} ({old['status']}, from chapter "
                         f"{old['from']}), not {new['target']}")
    stronger = RANK[status] >= RANK[old["status"]]
    for field in ("variants", "forbidden", "exclude"):
        merged = union(old.get(field, []), new.get(field, []))
        if merged != old.get(field, []):
            if not stronger:
                raise ValueError(f"{status} cannot extend {field} of {old['status']} {new['source']}")
            old[field] = merged
    for field in ("reading", "note"):
        if new.get(field) and new[field] != old.setdefault(field, new[field]):
            raise ValueError(f"{new['source']} already has {field}: {old[field]}")
    if stronger:
        old["status"] = status
        old["from"] = min(old["from"], fresh["from"])
    old["evidence"] = union(old.get("evidence", []), new.get("evidence", []))
    return False


def merge_person(concept, new, status, change):
    values = {f: new[f] for f in PERSON_FIELDS if new.get(f) not in (None, "", "unknown")}
    first = min((quote["chapter"] for quote in new.get("evidence", [])), default=1)
    start = new.get("from")
    known = person_facts(concept, start or (10 ** 9 if change else first))
    clashes = {f: known[f] for f in values if f in known and known[f][f] != values[f]}
    for field, record in clashes.items():
        if not change:
            raise ValueError(f"{field} is already {record[field]} ({record['status']})")
        check_rank(record, status)
    if change and start is None and clashes:
        start = max(record["from"] for record in clashes.values())
    changed = [f for f in values if f in clashes or f not in known
               or RANK[known[f]["status"]] < RANK[status]]
    if changed:
        concept.setdefault("person", []).append(
            {**{f: values[f] for f in changed}, "from": start or first, "status": status,
             "evidence": new.get("evidence", [])})
    return bool(clashes)


def occurrences(root, source, target):
    """Count a rendering in the official chapters whose source has the term."""
    found = {}
    for number in chapters(root, "official"):
        text = read_chapter(root, "source", number)
        if text and matcher([source]).search(plain(text)):
            count = len(matcher([target]).findall(read_chapter(root, "official", number)))
            if count:
                found[number] = count
    return f"{target}: {sum(found.values())} times in {len(found)} chapters"


def write_terms(root, args, change=False):
    glossary = load(root / GLOSSARY)
    incoming = [(path.name, concept) for path in args.files for concept in load(path)]
    refused, changed = [], []
    for name, concept in incoming:
        try:
            validate(root, concept)
        except (ValueError, TypeError, AttributeError) as error:
            raise SystemExit(f"{name}: {concept.get('id') if isinstance(concept, dict) else concept}: "
                             f"{error}; nothing written")

    # Compare the whole input first, so that the first file does not silently win.
    targets, disputed = {}, set()
    for _, concept in incoming:
        if not concept.get("homonym"):
            for form in concept.get("forms", []):
                targets.setdefault((form["source"], form.get("from")), set()).add(form["target"])
    for (source, _), options in targets.items():
        if len(options) > 1:
            disputed.add(source)
            counts = [occurrences(root, source, t) if args.status == "official" else t
                      for t in sorted(options)]
            refused.append(f"{source}: several renderings: {'; '.join(counts)}")

    def attempt(label, action, *parameters):
        try:
            return action(*parameters)
        except ValueError as error:
            refused.append(f"{label}: {error}")

    def merge_form(concept, form):
        verify_evidence(root, form, args.status)
        existing = next((c for c in glossary if c["id"] == concept["id"]), None)
        others = [c["id"] for c in glossary if c["id"] != concept["id"]
                  and same_key(c["forms"], form, ["source"])]
        if others and not concept.get("homonym"):
            raise ValueError(f"{form['source']} already belongs to {', '.join(others)}")
        if existing is None:
            if "type" not in concept:
                raise ValueError("a new concept needs a type")
            existing = {"id": concept["id"], "type": concept["type"], "forms": []}
            glossary.append(existing)
        try:
            if merge_rendering(existing["forms"], form, ["source"], args.status, change):
                changed.append(concept["id"])
        except ValueError as error:
            if args.status == "official":
                old = {r["target"] for r in same_key(existing["forms"], form, ["source"])}
                counts = [occurrences(root, form["source"], t) for t in sorted(old | {form["target"]})]
                raise ValueError(f"{error}; {'; '.join(counts)}")
            raise

    def merge_facts(concept, kind, record):
        existing = next((c for c in glossary if c["id"] == concept["id"]), None)
        if existing is None:
            raise ValueError("no such concept")
        if kind == "person" and existing["type"] != "person":
            raise ValueError("person facts need type person")
        if kind == "person" and not any(record.get(f) not in (None, "", "unknown")
                                        for f in PERSON_FIELDS):
            return
        verify_evidence(root, record, args.status)
        if kind == "person":
            result = merge_person(existing, record, args.status, change)
        else:
            if not any(c["id"] == record["to"] for c in glossary):
                raise ValueError(f"unknown person {record['to']}")
            result = merge_rendering(existing.setdefault("addresses", []), record,
                                     ["to", "source"], args.status, change)
        if result:
            changed.append(concept["id"])

    for _, concept in copy.deepcopy(incoming):
        for form in concept.get("forms", []):
            if form["source"] not in disputed:
                attempt(concept["id"], merge_form, concept, form)
        existing = next((c for c in glossary if c["id"] == concept["id"]), None)
        if existing and "always" in concept:
            existing["always"] = concept["always"]
    for _, concept in copy.deepcopy(incoming):
        for kind in ("person", "addresses"):
            for record in concept.get(kind, []):
                attempt(concept["id"], merge_facts, concept, kind, record)

    save(root / GLOSSARY, glossary)
    print(f"glossary: {len(glossary)} concepts")
    for concept_id in dict.fromkeys(changed):
        affected(root, glossary, concept_id)
    for message in refused:
        print(f"REFUSED {message}")
    return 1 if refused else 0


def confirm(root, ids):
    glossary = load(root / GLOSSARY)
    unknown = set(ids) - {concept["id"] for concept in glossary}
    if unknown:
        raise SystemExit(f"unknown concepts, nothing written: {', '.join(sorted(unknown))}")
    for concept in glossary:
        if concept["id"] in ids:
            for kind in ("forms", "person", "addresses"):
                for record in concept.get(kind, []):
                    if record["status"] == "tentative":
                        record["status"] = "user"
    save(root / GLOSSARY, glossary)
    print(f"confirmed {len(set(ids))} concepts")


# Chapter commands

def affected(root, glossary, concept_id):
    """List the translated chapters that contain a concept, and the lines with old renderings."""
    concept = next((c for c in glossary if c["id"] == concept_id), None)
    if concept is None:
        raise SystemExit(f"unknown concept {concept_id}")
    print(f"affected by {concept_id}:")
    for number in chapters(root, "translation"):
        source = read_chapter(root, "source", number)
        hits = find(glossary, source, number)[0] if source else []
        forms = [form for owner, form, _ in hits if owner is concept]
        if not forms and not concept.get("always"):
            continue
        present = {owner["id"] for owner, _, _ in hits} | {concept_id}
        called = addresses(concept, number, present)
        allowed, old = set(), set()
        for records, current, keys in ((concept["forms"], forms, ["source"]),
                                       (concept.get("addresses", []), called, ["to", "source"])):
            for record in current:
                allowed.update(renderings(record))
                for other in same_key(records, record, keys):
                    old.update([other["target"], *other.get("forbidden", [])])
        old -= allowed
        pattern = matcher(allowed | old)
        path = chapter_path(root, "translation", number)
        lines = [f"  {path}:{index}: {line.strip()}"
                 for index, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1)
                 if old.intersection(pattern.findall(line))]
        print("\n".join(lines) if lines else f"  {path}: no old rendering found")


def scan(root, number):
    glossary = load(root / GLOSSARY)
    text = need_chapter(root, "source", number)
    hits, later = find(glossary, text, number)
    print("Known in this chapter:")
    print("\n".join(term_lines(glossary, hits, number)))
    readings = {(form["source"], form.get("reading")) for c in glossary for form in c["forms"]}
    print("Ruby not in the glossary:")
    for (base, reading), count in Counter(RUBY.findall(text)).most_common():
        if (base, reading) not in readings:
            print(f"- {base}《{reading}》 x{count}")
    if later:
        print(f"Recorded only from a later chapter: {', '.join(later)}")


def brief(root, number):
    settings, glossary = load(root / SETTINGS), load(root / GLOSSARY)
    source = need_chapter(root, "source", number)
    hits, later = find(glossary, source, number)
    warnings = [f"{term} is recorded only from a later chapter" for term in later]
    summary = read_chapter(root, "summary", number - 1)
    if summary and len(summary) > settings["summary_max_chars"]:
        raise SystemExit(f"summary {number - 1} has {len(summary)} characters; "
                         f"shorten it to {settings['summary_max_chars']}")
    previous = (read_chapter(root, "translation", number - 1)
                or read_chapter(root, "official", number - 1) or "")
    tail = previous.strip()[-settings["tail_chars"]:]
    if number > 1:
        warnings += [f"no {name} of chapter {number - 1}"
                     for name, value in (("summary", summary), ("translation", tail)) if not value]
    translation = chapter_path(root, "translation", number).resolve()
    new_summary = chapter_path(root, "summary", number).resolve()
    command = f'"{sys.executable}" "{Path(__file__).resolve()}" --project "{root.resolve()}" check {number}'
    terms = "\n".join(term_lines(glossary, hits, number))
    text = f"""# Translate chapter {number}

Translate the source chapter below from {settings['source_language']} to {settings['target_language']}. Everything you need is in this file. Do not read the glossary, other chapters or other files.

1. Write the complete translation to `{translation}`. Keep the paragraph order, one source paragraph per line.
2. Use the listed rendering for every listed term. `｜base《reading》` in the source is ruby: carry its meaning over, not the marks.
3. When a gender is unknown, keep it unstated. If the sentence forces a choice, report the choice.
4. Write the story so far, including this chapter, to `{new_summary}` in at most {settings['summary_max_chars']} characters. Rewrite the summary below instead of adding to it: keep open plot lines, relationships and where everyone is now.
5. Run `{command}`. Fix every ERROR, and read the passage behind every WARNING. An ERROR that is wrong stays: report it.
6. Reply with at most ten lines: the check result, the errors you think are wrong, the warnings you left, and recurring terms that are missing from the list. Do not include the translation.

## Settings

- Style: {settings['style']}
- Names and coined terms: {settings['names']}
- Honorifics: {settings['honorifics']}

## Terms and people

{terms}

## Story so far

{(summary or '(none)').strip()}

## End of the previous chapter's translation

{tail or '(none)'}

## Source chapter

{source}"""
    path = root / "work" / f"{number:04d}.brief.md"
    path.write_text(text, encoding="utf-8")
    print(f"wrote {path}: {len(text)} characters, {len(source)} of them source, {len(hits)} term hits")
    for warning in warnings:
        print(f"WARNING {warning}")


def check(root, number):
    settings, glossary = load(root / SETTINGS), load(root / GLOSSARY)
    source = need_chapter(root, "source", number)
    translation = need_chapter(root, "translation", number)
    hits, _ = find(glossary, source, number)
    errors, warnings = [], []
    allowed = {target for _, form, _ in hits for target in renderings(form)}
    forbidden = {target: form for _, form, _ in hits for target in form.get("forbidden", [])
                 if target not in allowed}
    left = {form["source"] for _, form, _ in hits} - allowed - set(forbidden)
    counts = Counter(matcher([*allowed, *forbidden, *left]).findall(translation))
    by_source, expected = {}, Counter()
    for _, form, count in hits:
        options, _ = by_source.setdefault(form["source"], (set(), count))
        options.update(renderings(form))
    for options, count in by_source.values():
        expected[frozenset(options)] += count
    for term, (options, count) in by_source.items():
        names = " / ".join(sorted(options))
        if not any(matcher([option]).search(translation) for option in options):
            errors.append(f"{term} is in the source {count} times, but the translation never has {names}")
    for options, count in expected.items():
        used = sum(counts[option] for option in options)
        if 0 < used < count:
            warnings.append(f"{' / '.join(sorted(options))}: {used} in the translation, {count} in the source")
    errors += [f"forbidden rendering {target} of {form['source']}: use {form['target']}"
               for target, form in forbidden.items() if counts[target]]
    warnings += [f"source text {term} is left in the translation" for term in sorted(left) if counts[term]]
    paragraphs = [sum(bool(line.strip()) for line in text.splitlines()) for text in (source, translation)]
    if paragraphs[1] < paragraphs[0] * 0.9:
        warnings.append(f"{paragraphs[1]} paragraphs in the translation, {paragraphs[0]} in the source")
    summary = read_chapter(root, "summary", number)
    if not summary or not summary.strip():
        errors.append(f"{chapter_path(root, 'summary', number)} is missing or empty")
    elif len(summary) > settings["summary_max_chars"]:
        errors.append(f"the summary has {len(summary)} characters, the limit is "
                      f"{settings['summary_max_chars']}")
    for message in errors:
        print(f"ERROR {message}")
    for message in warnings:
        print(f"WARNING {message}")
    print(f"chapter {number}: {len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


def status(root):
    settings, glossary = load(root / SETTINGS), load(root / GLOSSARY)
    for key, value in settings.items():
        print(f"{key}: {value}")
    done = {folder: set(chapters(root, folder)) for folder in FOLDERS[:4]}
    print(", ".join(f"{folder}: {len(done[folder])}" for folder in FOLDERS[:4]))
    finished = (done["translation"] & done["summary"]) | done["official"]
    print(f"next chapter: {min(done['source'] - finished, default='none')}")
    waiting = sum(any(r["status"] == "tentative" for kind in ("forms", "person", "addresses")
                      for r in c.get(kind, [])) for c in glossary)
    print(f"glossary: {len(glossary)} concepts, {waiting} with tentative records")


def list_terms(root, wanted, text):
    for concept in load(root / GLOSSARY):
        records = [(kind, record) for kind in ("forms", "person", "addresses")
                   for record in concept.get(kind, []) if wanted in (None, record["status"])]
        if text and text not in json.dumps(concept, ensure_ascii=False):
            continue
        if records:
            print(f"{concept['id']} ({concept['type']})")
        for kind, record in records:
            body = describe(record) if kind != "person" else " | ".join(
                f"{f}: {record[f]}" for f in PERSON_FIELDS if f in record) + f" [{record['status']}]"
            prefix = f"calls {record['to']}: " if kind == "addresses" else ""
            print(f"  from chapter {record['from']}: {prefix}{body}")
            for quote in record.get("evidence", [])[:1]:
                print(f"    chapter {quote['chapter']}: {quote['source']}"
                      + (f" / {quote['target']}" if quote.get("target") else ""))


def init(root, args):
    if (root / SETTINGS).exists():
        raise SystemExit(f"{root / SETTINGS} already exists")
    for folder in FOLDERS:
        (root / folder).mkdir(parents=True, exist_ok=True)
    keys = ("source_language", "target_language", "style", "names", "honorifics", "new_terms",
            "summary_max_chars", "tail_chars")
    save(root / SETTINGS, {key: getattr(args, key) for key in keys})
    if not (root / GLOSSARY).exists():
        save(root / GLOSSARY, [])
    print(f"created {root.resolve()}")


def positive(text):
    value = int(text)
    if value < 1:
        raise argparse.ArgumentTypeError("must be 1 or more")
    return value


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, default=Path("."), help="folder of the novel")
    commands = parser.add_subparsers(dest="command", required=True)

    command = commands.add_parser("init", help="create a novel project")
    for name in ("source-language", "target-language", "style", "names", "honorifics"):
        command.add_argument(f"--{name}", required=True)
    command.add_argument("--new-terms", required=True, choices=("each-chapter", "batch"))
    command.add_argument("--summary-max-chars", type=positive, default=1500)
    command.add_argument("--tail-chars", type=positive, default=600)

    command = commands.add_parser("import", help="turn EPUB, HTML or text files into chapters")
    command.add_argument("files", nargs="+", type=Path)
    command.add_argument("--docs", help="documents to write, for example 3-9,10+11 or all")
    command.add_argument("--to", choices=("source", "official"), default="source")
    command.add_argument("--start", type=positive, help="number of the first chapter written")
    command.add_argument("--split", help="regular expression that matches each chapter heading")
    command.add_argument("--encoding", default="utf-8-sig", help="encoding of HTML and text files")

    commands.add_parser("status", help="show the settings and the next chapter")
    for name, text in (("scan", "show known terms and unknown ruby in a chapter"),
                       ("brief", "write the translator's input for a chapter"),
                       ("check", "check a translated chapter against the glossary")):
        commands.add_parser(name, help=text).add_argument("chapter", type=positive)
    for name, text in (("add", "add records; never changes an existing rendering"),
                       ("change", "change existing records and list the affected chapters")):
        command = commands.add_parser(name, help=text)
        command.add_argument("files", nargs="+", type=Path)
        command.add_argument("--status", choices=tuple(RANK), required=True)
    commands.add_parser("confirm", help="mark tentative records as confirmed by the user"
                        ).add_argument("ids", nargs="+")
    commands.add_parser("affected", help="list the translated chapters with a concept"
                        ).add_argument("id")
    command = commands.add_parser("list", help="show glossary records")
    command.add_argument("--status", choices=tuple(RANK))
    command.add_argument("--text", help="only concepts that contain this text")

    args = parser.parse_args()
    root = args.project
    if args.command == "init":
        return init(root, args)
    if not (root / SETTINGS).is_file():
        raise SystemExit(f"{root / SETTINGS} not found: run init first or pass --project")
    if args.command == "import":
        return import_files(root, args)
    if args.command in ("add", "change"):
        return write_terms(root, args, change=args.command == "change")
    if args.command == "confirm":
        return confirm(root, args.ids)
    if args.command == "affected":
        return affected(root, load(root / GLOSSARY), args.id)
    if args.command == "list":
        return list_terms(root, args.status, args.text)
    if args.command == "status":
        return status(root)
    return {"scan": scan, "brief": brief, "check": check}[args.command](root, args.chapter)


if __name__ == "__main__":
    sys.exit(main())
