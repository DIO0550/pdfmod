"""マージ後の記録を検査し、直近の対策以降に発生した指摘を分類する。"""
import argparse
from collections import defaultdict
from datetime import datetime, timezone
import json
import re
from pathlib import Path
import subprocess
import sys


ROOT = Path(__file__).resolve().parent
SOURCES = ("human", "bot", "ci", "internal")
DECISIONS = ("accepted", "rejected", "false-positive")


def timestamp(value):
    time = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if time.tzinfo is None:
        raise ValueError("タイムゾーンが必要です")
    return time.astimezone(timezone.utc)


def draft(pr):
    if not pr["mergedAt"]:
        raise ValueError("未マージの PR です")
    if not pr["files"] or all(
        re.fullmatch(r"harness/records/pr-[1-9][0-9]*\.json", f["path"]) for f in pr["files"]
    ):
        raise ValueError("記録専用または変更のない PR は対象外です")
    return dict(pr=pr["number"], mergedAt=pr["mergedAt"], measured=False,
                evidence="", findings=[], interventions=[])


def label(value):
    if not isinstance(value, str) or not value.strip() or value != value.strip():
        raise ValueError("空欄または前後に空白があります")
    return value


def summarize(records):
    seen = set()
    pending = []
    findings = defaultdict(list)
    latest = {}
    for record in sorted(records, key=lambda r: timestamp(r["mergedAt"])):
        number = record["pr"]
        if type(number) is not int or number < 1 or number in seen:
            raise ValueError(f"PR 番号の不正または重複 {number}")
        seen.add(number)
        time = timestamp(record["mergedAt"])
        label(record["evidence"])
        if type(record["measured"]) is not bool:
            raise ValueError(f"#{number} measured は真偽値です")
        if not isinstance(record["findings"], list) or not isinstance(record["interventions"], list):
            raise ValueError(f"#{number} findings と interventions は配列です")
        if not record["measured"]:
            pending.append(number)
            if record["findings"] or record["interventions"]:
                raise ValueError(f"#{number} 未計測の記録に件数を含められません")
        ids = set()
        for item in record["findings"]:
            key = label(item["id"])
            if key in ids:
                raise ValueError(f"#{number} 同じ指摘を重複登録しています")
            ids.add(key)
            if item["source"] not in SOURCES or item["decision"] not in DECISIONS:
                raise ValueError(f"#{number} 検出元または採否が不明です")
            for field in ("category", "cause", "evidence", "action"):
                label(item[field])
            findings[item["category"]].append((time, number, item))
        for fix in record["interventions"]:
            if fix["kind"] not in ("test", "check", "case"):
                raise ValueError(f"#{number} 対策の種類が不明です")
            label(fix["path"])
            latest[label(fix["category"])] = time

    rows = []
    for category in findings.keys() | latest.keys():
        after = latest.get(category)
        window = [(pr, item) for time, pr, item in findings[category] if not after or time > after]
        internal = sum(item["source"] == "internal" for _, item in window)
        external = [(pr, item) for pr, item in window
                    if item["source"] != "internal" and item["decision"] == "accepted"]
        rows.append((category, external, internal, after))
    return sorted(rows, key=lambda row: (-len(row[1]), row[2], row[0])), pending


def report(directory, category):
    records = []
    for path in directory.glob("pr-*.json"):
        record = json.loads(path.read_text(encoding="utf-8"))
        if path.name != f"pr-{record['pr']}.json":
            raise ValueError(f"{path.name} と PR 番号が一致しません")
        records.append(record)
    rows, pending = summarize(records)
    print(f"計測 {len(records)-len(pending)} 本 / 未計測 {pending}")
    print("分類 | 外部 | 内部 | 直近の対策 (UTC)")
    for name, external, internal, after in rows:
        if category and category != name:
            continue
        print(name, len(external), internal, after or "未実施", sep=" | ")
        if category:
            for number, item in external:
                print(f"  #{number} {item['cause']} ({item['evidence']})")
    candidate = rows[0][0] if rows and len(rows[0][1]) >= 2 else "なし"
    print("改善候補", candidate)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", type=Path, default=ROOT)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--new", type=int, metavar="PR")
    mode.add_argument("--list", metavar="CATEGORY")
    args = parser.parse_args()
    if not args.directory.is_dir():
        parser.error("記録ディレクトリが存在しません")
    if args.new is None:
        report(args.directory, args.list)
        return
    result = subprocess.check_output(["gh", "pr", "view", str(args.new), "--repo", "DIO0550/pdfmod",
                                      "--json", "number,mergedAt,files"], text=True)
    record = draft(json.loads(result))
    with (args.directory / f"pr-{args.new}.json").open("x", encoding="utf-8") as stream:
        print(json.dumps(record, indent=2), file=stream)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f"記録を確認してください: {error}")
