"""Generate NorthLex's built-in v1 packs from checked-out ECDICT and NGSL release CSVs."""

import argparse
import csv
import hashlib
import json
import re
from pathlib import Path


ECDICT_URL = "https://github.com/skywind3000/ECDICT"
NGSL_URL = "https://www.newgeneralservicelist.com/new-general-service-list"
NGSL_LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/"
WORD_FORM = re.compile(r"[a-z]+(?:[-'][a-z]+)*")
HAS_CHINESE = re.compile(r"[\u3400-\u9fff]")
PART_PREFIX = re.compile(r"^([a-z]{1,6})\.\s*")
PARTS = {
    "n": "noun", "v": "verb", "vt": "verb", "vi": "verb", "a": "adjective",
    "adj": "adjective", "ad": "adverb", "adv": "adverb", "prep": "preposition",
    "pron": "pronoun", "conj": "conjunction", "int": "interjection", "interj": "interjection",
    "art": "article", "aux": "auxiliary", "det": "determiner", "num": "numeral", "abbr": "abbreviation",
}
MISSING_RANK = 1_000_000


def rank(field):
    return int(field) if field and field.isdecimal() and int(field) > 0 else MISSING_RANK


def extract_senses(row):
    phonetic = row["phonetic"].strip().strip("/[]")
    senses = {}
    for fragment in row["translation"].replace("\\n", "\n").splitlines():
        meaning = fragment.strip()
        if not HAS_CHINESE.search(meaning) or meaning.startswith("[网络]"):
            continue
        part = None
        prefix = PART_PREFIX.match(meaning)
        if prefix and prefix[1] in PARTS:
            part = PARTS[prefix[1]]
            meaning = meaning[prefix.end():].strip()
        anchor = hashlib.sha256(f"{part or ''}|{meaning}".encode("utf-8")).hexdigest()[:12]
        sense = {"id": f"ecdict-{anchor}", "meaning": meaning}
        if part:
            sense["partOfSpeech"] = part
        if phonetic:
            sense["phonetics"] = {"en-GB": f"/{phonetic}/"}
        senses[sense["id"]] = sense
    return list(senses.values())


def load_dictionary(source):
    dictionary = {}
    with source.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            tags = set(row["tag"].split())
            word = row["word"].strip()
            if not (tags & {"cet4", "cet6"} and WORD_FORM.fullmatch(word)):
                continue
            senses = extract_senses(row)
            if senses:
                dictionary[word] = {
                    "tags": tags, "rank": (rank(row["frq"]), rank(row["bnc"]), word), "senses": senses
                }
    return dictionary


def write_pack(target, pack_id, name, source_label, source_records, words, dictionary):
    entries = []
    for index, word in enumerate(words, start=1):
        first = (index - 1) // 500 * 500 + 1
        entries.append({
            "id": word, "word": word, "unit": f"第 {first}–{min(first + 499, len(words))} 词",
            "senses": dictionary[word]["senses"],
        })
    pack = {
        "schemaVersion": 1, "packId": pack_id, "revision": 1, "name": name,
        "language": "en", "translationLanguage": "zh-CN",
        "sourceLabel": source_label, "sources": source_records, "words": entries,
    }
    output = target / f"{pack_id}.json"
    output.write_text(json.dumps(pack, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{pack_id}: {len(entries)} words, {sum(len(entry['senses']) for entry in entries)} senses")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=Path("work/pack-sources"),
                        help="Directory with ecdict.csv, ecdict-license.txt, ngsl-1.2.csv and sources.json")
    parser.add_argument("--out", type=Path, default=Path("app/src/main/assets/packs"))
    args = parser.parse_args()
    source = args.source_dir
    args.out.mkdir(parents=True, exist_ok=True)
    urls = json.loads((source / "sources.json").read_text(encoding="utf-8"))
    dictionary = load_dictionary(source / "ecdict.csv")
    cet6 = sorted((word for word, item in dictionary.items() if "cet6" in item["tags"]),
                  key=lambda word: dictionary[word]["rank"])
    with (source / "ngsl-1.2.csv").open(encoding="utf-8-sig", newline="") as stream:
        ngsl = sorted(csv.DictReader(stream), key=lambda row: int(row["SFI Rank"]))
    exam_common = list(dict.fromkeys(row["Lemma"] for row in ngsl if row["Lemma"] in dictionary))
    ecdict_source = {
        "name": "ECDICT", "url": ECDICT_URL, "dataUrl": urls["ecdict.csv"],
        "license": "MIT", "licenseUrl": urls["ecdict-license.txt"],
        "licenseText": (source / "ecdict-license.txt").read_text(encoding="utf-8-sig"),
    }
    ngsl_source = {
        "name": "New General Service List 1.2", "authors": "Charles Browne, Brent Culligan and Joseph Phillips",
        "url": NGSL_URL, "dataUrl": urls["ngsl-1.2.csv"],
        "license": "CC BY-SA 4.0", "licenseUrl": NGSL_LICENSE,
        "changes": "保留 ECDICT 带 CET-4 或 CET-6 标签的词形，沿用 NGSL 排名并加入词典释义。",
    }
    write_pack(args.out, "northlex-cet6", "六级词汇", "ECDICT 六级标签 · 按通用词频排列",
               [ecdict_source], cet6, dictionary)
    write_pack(args.out, "northlex-exam-common", "四六级常用词", "NGSL 通用高频 · 筛选四六级标签",
               [ngsl_source, ecdict_source], exam_common, dictionary)


if __name__ == "__main__":
    main()
