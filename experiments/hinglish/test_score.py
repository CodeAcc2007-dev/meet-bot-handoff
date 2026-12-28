"""Offline checks for the synthetic benchmark. No keys or network needed."""
import json
import unittest
from pathlib import Path
from score import REF, ENDS, edits, summary, timings, tokens

class ScoringTests(unittest.TestCase):
    def test_spelling_is_normalized_but_threshold_direction_counts(self):
        self.assertEqual(tokens("सप्लायर के कोटेशन, डिलीवरी"), tokens("supplier के quotation delivery"))
        self.assertEqual(tokens("₹50,000"), tokens("fifty thousand rupees"))
        self.assertEqual(edits(tokens("above ₹50,000"),tokens("about 50000 rupees")),1)
        self.assertEqual(edits(tokens("quotation"),tokens("location")),1)

    def test_missing_or_merged_finals(self):
        self.assertEqual(timings([],1),[None,None,None])
        self.assertEqual(timings([dict(text=REF[1],ms=12000)],1),[12000-t for t in ENDS[1]])
        self.assertEqual(timings([dict(text="How did you build the RFQ app?",ms=7500)],1),
                         [None,7500-ENDS[1][1],None])

    def test_archived_results_match_saved_text(self):
        data=json.loads(Path(__file__).with_name("results.json").read_text())
        for name,rows in data.items():
            self.assertEqual(len(rows),5,name)
            self.assertEqual(summary(rows)["errors"],0)
            for record in rows:
                for c,key in enumerate(["en","hi"]):
                    sample=record[key]
                    ref=tokens(REF[c])
                    self.assertEqual(len(ref),sample["words"])
                    self.assertEqual(edits(ref,tokens(" ".join(t["text"] for t in sample["turns"]))),sample["errors"])
                    self.assertEqual(timings(sample["turns"],c),sample["latency"])
                    self.assertTrue(all(t is None or t>=0 for t in sample["latency"]))
        self.assertEqual(summary(data["nova3-200"])["lines"],30)
        self.assertEqual(summary(data["nova2"])["hiMedian"],None)

if __name__=="__main__":
    unittest.main()
