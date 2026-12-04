import unittest

from analyze import bootstrap, interval, load_rows, plan, report, summarize


def row(person, case, arm, truth, response, status):
    return dict(participant_key=person, case_id=case, condition=arm, truth=truth,
                split="development", origin="correct" if truth else "seeded",
                response=response, status=status, timeout=status == "timeout",
                confidence=4 if response else None, elapsed_s=20 if response else None,
                evidence_hash="v", checker_response="approve" if truth else "reject")


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            row("p1", "c1", "raw", False, "approve", "completed"),
            row("p2", "c1", "raw", False, None, "timeout"),
            row("p3", "c2", "raw", False, None, "assigned"),
            row("p1", "c3", "raw", True, "reject", "completed"),
            row("p2", "c3", "raw", True, "approve", "completed"),
        ]

    def test_denominators_and_worst_case(self):
        s = summarize(load_rows({"version": 1, "closed": True, "rows": self.rows}))
        self.assertEqual((s["fa"], s["wrong"], s["unresolved_wrong"]), (1, 3, 2))
        self.assertEqual((s["fr"], s["correct"], s["timeout"]), (1, 2, 1))
        self.assertEqual((s["accurate"], s["completed"], s["n"]), (1, 3, 5))
        output = report(self.rows, 100)
        self.assertIn("1/3 (33.3%)", output)
        self.assertIn("3/3 (100.0%)", output)
        self.assertIn("No assignments in this split.", output)
        self.assertIn("Automatic checker | 0/3 (0.0%) | 0/2 (0.0%)", output)

    def test_duplicate_and_unresolved_answer_rejected(self):
        with self.assertRaisesRegex(ValueError, "duplicate"):
            load_rows({"version": 1, "closed": True, "rows": self.rows * 2})
        self.rows[1]["response"] = "reject"
        with self.assertRaisesRegex(ValueError, "unresolved"):
            load_rows({"version": 1, "closed": True, "rows": self.rows})

    def test_uncertainty_and_no_data(self):
        self.assertEqual(bootstrap(self.rows, 20), bootstrap(self.rows, 20))
        self.assertEqual(interval([0.0]*50, 100, True), "insufficient coverage")
        self.assertIn("No eligible records", report([]))

    def test_constant_arm_and_collapsed_contrast_intervals(self):
        rows = [row(f"p{i}", f"c{j}", ("raw", "author", "independent")[(i + j) % 3],
                    False, "approve" if (i + j) % 3 == 1 or ((i + j) % 3 == 2 and i % 2) else "reject",
                    "completed") for i in range(6) for j in range(6)]
        output = report(rows, 200)
        self.assertIn("Raw records | 12 | 0/12 (0.0%) | uninformative", output)
        self.assertIn("Author evidence | 12 | 12/12 (100.0%) | uninformative", output)
        self.assertIn("Reconciliation | 12 | 6/12 (50.0%) | [", output)
        self.assertIn("Author evidence minus Raw records | +100.0 pp | uninformative", output)
        self.assertIn("Reconciliation minus Raw records | +50.0 pp | uninformative", output)
        self.assertEqual(interval([0]*99 + [0.1], 100, True, " pp"), "uninformative")

    def test_planning_preserves_block_and_budget(self):
        rows = [row(f"p{i}", f"c{j}", ("raw", "author", "independent")[j%3],
                    False, "approve" if (i + j) % 4 else "reject", "completed")
                for i in range(6) for j in range(6)]
        text = " ".join(plan(rows, 20, 30, 10))
        self.assertIn("Planning target: 30 participants", text)
        self.assertIn("180.00 currency units", text)
        self.assertIn("Await at least six", " ".join(plan(rows[:-1], 20, 30, 10)))
        with self.assertRaisesRegex(ValueError, "closed"):
            load_rows({"version": 1, "closed": False, "rows": rows})

    def test_checker_is_from_export(self):
        self.rows[0]["checker_response"] = "approve"
        self.assertIn("Automatic checker | 1/3 (33.3%)", report(self.rows, 50))
        del self.rows[0]["checker_response"]
        self.assertIn("Automatic checker | unavailable", report(self.rows, 50))


if __name__ == "__main__":
    unittest.main()
