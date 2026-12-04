import type { StudyCase } from "../server/study.ts";

function makeCase(split: "practice" | "development" | "held-out", number: number): StudyCase {
  const prefix = { practice: "P", development: "D", "held-out": "H" }[split];
  const id = `${prefix}-DEMO-${String(number).padStart(2, "0")}`;
  const unit = split === "held-out" ? "shipment" : "booking";
  const metric = `Among distinct paid ${unit}s in each month, calculate the share from repeat customers. Exclude refunded records and round to one decimal place.`;
  const months = ["April", "May"] as const;
  const monthData = months.map((month, index) => {
    const paid = 3 + ((number + index * 2) % 4);
    const repeat = 1 + ((number * 3 + index) % (paid - 1));
    const records = Array.from({ length: paid + 1 }, (_, row) => ({
      [unit]: `${id}-${index + 1}-${row + 1}`,
      month,
      customer: row < repeat || row === paid ? "Repeat" : "New",
      status: row === paid ? "Refunded" : "Paid",
    }));
    return { month, paid, repeat, records, share: (repeat / paid * 100).toFixed(1) };
  });
  const [earlier, later] = monthData;
  const incorrect = number % 4 === 0;
  const reported = incorrect ? (later.repeat / (later.paid + 1) * 100).toFixed(1) : later.share;

  return {
    id,
    title: split === "practice" ? "Practice · repeat customer share" : `Repeat ${unit} share`,
    metric,
    claim: `The repeat customer share among paid ${unit}s was ${earlier.share}% in April and ${reported}% in May.`,
    schema: `${unit}-demo`,
    split,
    origin: incorrect ? "seeded" : "correct",
    truth: !incorrect,
    records: monthData.flatMap(({ records }) => records),
    author: monthData.map(({ month, records }) => ({ label: month, value: `${records[0][unit]} · Repeat · Paid` })),
    independent: monthData.map(({ month, repeat, paid, share }) => ({ label: month, value: `${repeat} of ${paid} paid · ${share}%` })),
    checker_response: incorrect ? "reject" : "approve",
  };
}

export const demoCases: StudyCase[] = [
  makeCase("practice", 0),
  ...Array.from({ length: 30 }, (_, i) => makeCase("development", i + 1)),
  ...Array.from({ length: 6 }, (_, i) => makeCase("held-out", i + 1)),
];
