import runpy
from pathlib import Path
import unittest

records = runpy.run_path(str(Path(__file__).parents[1] / "records/count.py"))
draft, summarize = records["draft"], records["summarize"]


def sample(number, **changes):
    data = dict(pr=number, mergedAt=f"2026-01-{number:02}T00:00:00Z",
                measured=True, evidence="確認記録", findings=[], interventions=[])
    return {**data, **changes}


def finding(**changes):
    data = dict(id="1", source="ci", decision="accepted", category="type",
                cause="型検査の対象外", evidence="CI log", action="設定を追加")
    return {**data, **changes}


class Records(unittest.TestCase):
    def test_ignore_unmerged_and_record_only(self):
        pr = dict(number=2, mergedAt=None, files=[dict(path="file")])
        with self.assertRaises(ValueError):
            draft(pr)
        pr["mergedAt"] = "2026-01-02T00:00:00Z"
        self.assertFalse(draft(pr)["measured"])
        with self.assertRaises(ValueError):
            draft(dict(pr, files=[dict(path="harness/records/pr-1.json")]))

    def test_duplicate_or_missing_evidence(self):
        for inputs in ([sample(1), sample(1)], [sample(1, evidence=" ")],
                       [sample(1, findings=[finding(), finding()])],
                       [sample(1, measured=False, findings=[finding()])]):
            with self.assertRaises(ValueError):
                summarize(inputs)

    def test_zero_and_unmeasured(self):
        self.assertEqual(summarize([sample(1), sample(2, measured=False)]), ([], [2]))

    def test_only_external_accepted_after_intervention(self):
        before = sample(1, findings=[finding()])
        fix = sample(2, interventions=[dict(category="type", kind="check", path="tsconfig.json")])
        after = sample(3, findings=[finding(), finding(id="2", source="internal"),
                                   finding(id="3", decision="false-positive"), finding(id="4", decision="rejected")])
        again = sample(4, findings=[finding(source="human")])
        rows, _ = summarize([again, after, fix, before])
        self.assertEqual([pr for pr, _ in rows[0][1]], [3, 4])
        self.assertEqual(rows[0][2], 1)

    def test_tie_favors_fewer_internal_detections(self):
        rows, _ = summarize([sample(1, findings=[finding(), finding(id="2", category="test"),
                                                finding(id="3", source="internal")])])
        self.assertEqual(rows[0][0], "test")

    def test_repository_records_are_valid(self):
        records["report"](records["ROOT"], None)
