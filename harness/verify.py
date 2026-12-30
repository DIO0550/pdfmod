"""PR の実操作記録を現在のコミットと照合する。"""
import json
import subprocess
import sys
from pathlib import Path


def check(plan, rows, head):
    if not isinstance(plan, list) or not plan or not isinstance(rows, list):
        raise ValueError("計画と実測は配列で指定してください")
    for record in plan + rows:
        if not isinstance(record, dict) or not str(record.get("id") or "").strip():
            raise ValueError("条件 ID が必要です")
    planned = {item["id"]: item for item in plan}
    measured = {item["id"]: item for item in rows}
    if (len(planned) != len(plan) or len(measured) != len(rows)
            or planned.keys() != measured.keys()):
        raise ValueError("条件の漏れ・重複・計画外の行があります")
    for key, item in planned.items():
        row = measured[key]
        for source, fields in [(item, ("id", "action", "expected")), (row, ("actual", "evidence"))]:
            for field in fields:
                if not isinstance(source.get(field), str) or not source[field].strip():
                    raise ValueError(f"{key}: {field} が空です")
        if row.get("sha") != head or row.get("status") != "確認済み":
            raise ValueError(f"{key}: 対象版または判定を再確認してください")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("python3 harness/verify.py PLAN.json RESULTS.json")
    try:
        revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
        if subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=normal"]):
            sys.exit("未コミットの変更があります")
        check(*(json.loads(Path(p).read_text()) for p in sys.argv[1:]), revision)
        print(f"{revision} 実操作の条件・版・記録欄が揃っています")
    except (OSError, ValueError, TypeError) as error:
        sys.exit(str(error))
