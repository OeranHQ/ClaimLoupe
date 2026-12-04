#!/usr/bin/env python3
"""Produce a Markdown report from a consent-permitted ClaimLoupe v1 JSON export."""
import argparse
from collections import Counter
import json
from math import ceil, isfinite
import random
from statistics import mean, median, stdev

ARMS = ("raw", "author", "independent")
NAMES = {"raw": "Raw records", "author": "Author evidence", "independent": "Reconciliation"}
SPLITS = ("development", "held-out")
STATES = ("assigned", "open", "completed", "timeout")
SEED = 5813


def load_rows(document):
    if document.get("version") != 1 or not isinstance(document.get("rows"), list):
        raise ValueError("Expected a ClaimLoupe version 1 export with a rows array.")
    if document.get("closed") is not True:
        raise ValueError("Only a closed, anonymized study export is eligible for analysis.")
    rows = document["rows"]
    seen = set()
    for i, row in enumerate(rows, 1):
        error = f"Invalid assignment at row {i}"
        if not isinstance(row, dict):
            raise ValueError(error)
        for key in ("case_id", "participant_key"):
            if not isinstance(row.get(key), str) or not row[key]:
                raise ValueError(f"{error}: missing {key}.")
        pair = row["participant_key"], row["case_id"]
        if pair in seen:
            raise ValueError(f"{error}: duplicate participant/case.")
        seen.add(pair)
        if (row.get("condition") not in ARMS or row.get("split") not in SPLITS
            or row.get("status") not in STATES or type(row.get("truth")) is not bool
            or row.get("origin") not in ("correct", "natural", "seeded")
            or row["truth"] != (row["origin"] == "correct")):
            raise ValueError(f"{error}: unknown label or inconsistent truth.")
        if type(row.get("timeout")) is not bool or row["timeout"] != (row["status"] == "timeout"):
            raise ValueError(f"{error}: inconsistent timeout.")
        answered = row["status"] == "completed"
        if answered and row.get("response") not in ("approve", "reject"):
            raise ValueError(f"{error}: missing completed verdict.")
        if not answered and (row.get("response") is not None or row.get("confidence") is not None):
            raise ValueError(f"{error}: unresolved assignment has an answer.")
        for key in ("confidence", "elapsed_s"):
            value = row.get(key)
            if answered and (type(value) not in (float, int) or not isfinite(value)):
                raise ValueError(f"{error}: invalid {key}.")
        if answered and (type(row["confidence"]) is not int or not 1 <= row["confidence"] <= 5):
            raise ValueError(f"{error}: confidence must be an integer from 1 to 5.")
        if answered and not (0 <= row["elapsed_s"] <= 180):
            raise ValueError(f"{error}: elapsed_s outside the review window.")
        if row.get("checker_response") not in (None, "approve", "reject"):
            raise ValueError(f"{error}: invalid checker_response.")
    return rows


def pct(num, den):
    return f"{100*num/den:.1f}%" if den else "—"


def fraction(num, den):
    return f"{num}/{den} ({pct(num, den)})" if den else "0/0 (—)"


def summarize(rows):
    completed = [r for r in rows if r["status"] == "completed"]
    wrong = [r for r in rows if not r["truth"]]
    correct = len(rows) - len(wrong)
    fa = sum(r["response"] == "approve" for r in wrong)
    fr = sum(r["truth"] and r["response"] == "reject" for r in rows)
    return dict(n=len(rows), wrong=len(wrong), correct=correct, completed=len(completed),
                fa=fa, fr=fr, accurate=len(completed)-fa-fr,
                unresolved_wrong=sum(r["status"] != "completed" for r in wrong),
                timeout=sum(r["timeout"] for r in rows),
                seconds=median(r["elapsed_s"] for r in completed) if completed else None,
                confidence=mean(r["confidence"] for r in completed) if completed else None)


def bootstrap(rows, draws):
    """Independently resample participant and case clusters with replacement."""
    rng = random.Random(SEED)
    people = sorted({r["participant_key"] for r in rows})
    cases = sorted({r["case_id"] for r in rows})
    wrong = [r for r in rows if not r["truth"]]
    estimates = {a: [] for a in (*ARMS, "author-raw", "independent-raw", "independent-author")}
    for _ in range(draws):
        pm = Counter(rng.choices(people, k=len(people)))
        cm = Counter(rng.choices(cases, k=len(cases)))
        den, fa = Counter(), Counter()
        for r in wrong:
            a = r["condition"]
            w = pm[r["participant_key"]] * cm[r["case_id"]]
            den[a] += w
            fa[a] += w * (r["response"] == "approve")
        rates = {a: fa[a] / den[a] for a in ARMS if den[a]}
        for a, rate in rates.items():
            estimates[a].append(rate)
        for key in ("author-raw", "independent-raw", "independent-author"):
            a, b = key.split("-")
            if a in rates and b in rates:
                estimates[key].append(rates[a] - rates[b])
    return estimates


def interval(samples, draws, eligible, suffix="%", *, constant_arm=False):
    if not eligible or len(samples) < 0.9 * draws:
        return "insufficient coverage"
    values = sorted(samples)
    lower = values[ceil(.025*len(values))-1]
    upper = values[ceil(.975*len(values))-1]
    if constant_arm or lower == upper:
        return "uninformative"
    return f"[{100*lower:.1f}, {100*upper:.1f}]{suffix}"


def table(out, columns, rows):
    out.append("| " + " | ".join(columns) + " |")
    out.append("| " + " | ".join("---" for _ in columns) + " |")
    out.extend("| " + " | ".join(map(str, row)) + " |" for row in rows)
    out.append("")


def report_split(rows, split, draws):
    out = [f"## {split.capitalize()} assignments", ""]
    if not rows:
        return out + ["No assignments in this split.", ""]
    groups = {a: [r for r in rows if r["condition"] == a] for a in ARMS}
    s = {a: summarize(g) for a, g in groups.items()}
    boot = bootstrap(rows, draws)
    constant_arm = {a: x["fa"] in (0, x["wrong"]) for a, x in s.items()}
    support = {}
    for a, group in groups.items():
        wrong = [r for r in group if not r["truth"]]
        support[a] = (len({r["participant_key"] for r in wrong}) >= 2
                      and len({r["case_id"] for r in wrong}) >= 2)
    out += ["### Primary outcome", ""]
    table(out, ["Condition", "Assigned", "Wrong approved / assigned wrong", "95% interval",
                "All unresolved wrong counted as approvals"], [
        [NAMES[a], x["n"], fraction(x["fa"], x["wrong"]), interval(boot[a], draws, support[a], constant_arm=constant_arm[a]),
         fraction(x["fa"] + x["unresolved_wrong"], x["wrong"])] for a, x in s.items()])
    diffs = []
    for key in ("author-raw", "independent-raw", "independent-author"):
        a, b = key.split("-")
        x, y = s[a], s[b]
        d = (f"{100*(x['fa']/x['wrong'] - y['fa']/y['wrong']):+.1f} pp"
             if x["wrong"] and y["wrong"] else "—")
        diffs.append([f"{NAMES[a]} minus {NAMES[b]}", d,
                      interval(boot[key], draws, support[a] and support[b], " pp",
                               constant_arm=constant_arm[a] or constant_arm[b])])
    table(out, ["Contrast", "Difference", "95% interval"], diffs)
    out += ["### Completion and review quality", ""]
    table(out, ["Condition", "Correct rejected / assigned correct", "Timeouts / assigned",
                "Still open or unstarted", "Completed / assigned", "Accurate / completed",
                "Median seconds¹", "Mean confidence¹"], [
        [NAMES[a], fraction(x["fr"], x["correct"]), fraction(x["timeout"], x["n"]),
         x["n"]-x["completed"]-x["timeout"], fraction(x["completed"], x["n"]),
         fraction(x["accurate"], x["completed"]),
         f"{x['seconds']:.1f}" if x["seconds"] is not None else "—",
         f"{x['confidence']:.2f}" if x["confidence"] is not None else "—"]
        for a, x in s.items()])
    out += ["¹ Completed reviews only.", "", "### Wrong reports by error origin", ""]
    table(out, ["Origin", "Condition", "Wrong approved / assigned wrong", "Unresolved wrong"],
          [[origin, NAMES[a], fraction(x["fa"], x["wrong"]), x["unresolved_wrong"]]
           for origin in ("natural", "seeded") for a, g in groups.items()
           for x in [summarize([r for r in g if r["origin"] == origin])]])
    out += ["### Baselines on the same assigned reports", ""]
    baselines = []
    for a, g in groups.items():
        for name in ("Always approve", "Automatic checker"):
            if name == "Automatic checker" and any(not r.get("checker_response") for r in g):
                baselines.append([NAMES[a], name, "unavailable", "unavailable", "unavailable"])
                continue
            simulated = [dict(r, response="approve" if name == "Always approve" else r["checker_response"],
                              status="completed", timeout=False, confidence=0, elapsed_s=0) for r in g]
            x = summarize(simulated)
            baselines.append([NAMES[a], name, fraction(x["fa"], x["wrong"]),
                              fraction(x["fr"], x["correct"]), fraction(x["accurate"], x["n"])])
    table(out, ["Allocation", "Baseline", "False approval", "False rejection", "Accuracy"], baselines)
    return out


def report(rows, draws=2000):
    out = ["# ClaimLoupe pilot analysis", "",
           f"{len(rows)} scored assignments · {len({r['participant_key'] for r in rows})} participants"
           f" · {len({r['case_id'] for r in rows})} distinct cases", ""]
    if not rows:
        return "\n".join(out + ["No eligible records in this export. Human outcomes and intervals are unavailable.", ""])
    for split in SPLITS:
        out += report_split([r for r in rows if r["split"] == split], split, draws)
    out += ["## Interpretation", "",
            "The denominator includes all assigned wrong reports, including unfinished work. "
            "The sensitivity column treats every unresolved wrong report as a false approval. "
            "A lower primary rate alongside reduced coverage can reflect unfinished reviews.", "",
            f"Intervals use {draws:,} two-way bootstrap replicates (seed {SEED}). Each replicate "
            "resamples participants and cases independently and weights their observed intersections. "
            "Intervals require two participants and two wrong cases per contributing arm and defined "
            "denominators in at least 90% of replicates. An interval is marked uninformative when "
            "every assigned wrong report in a contributing arm has the same approval indicator, "
            "or when the two percentile limits coincide. Resampling cannot reveal a decision outcome "
            "absent from an arm. Observed rates and differences are shown separately. Pilot intervals are descriptive.", ""]
    return "\n".join(out)


def plan(rows, halfwidth_pp, hourly_rate, overhead_min):
    rows = [r for r in rows if r["split"] == "development"]
    people = sorted({r["participant_key"] for r in rows})
    n = len(people)
    out = ["## Main-study planning scenario", ""]
    counts = Counter(r["participant_key"] for r in rows)
    if n < 6 or any(k != 6 for k in counts.values()) or any(r["status"] in ("assigned", "open") for r in rows):
        return out + ["Await at least six fully resolved pilot schedules (completed or timed out).", ""]
    arms = {a: [r for r in rows if r["condition"] == a and not r["truth"]]
            for a in ("raw", "independent")}
    if any(len({r["case_id"] for r in g}) < 2 for g in arms.values()):
        return out + ["Too few distinct wrong cases to size the reconciliation versus raw contrast.", ""]
    scores = Counter()
    for arm, group in arms.items():
        approved = sum(r["response"] == "approve" for r in group) / len(group)
        sign = 1 if arm == "independent" else -1
        for r in group:
            scores[r["participant_key"]] += sign * n * ((r["response"] == "approve") - approved) / len(group)
    variation = stdev(scores[p] for p in people)
    if variation == 0:
        return out + ["The observed contrast has no estimated between-person variation. A pilot-based target is unavailable.", ""]
    target = max(15, 15 * ceil((1.96 * variation / (halfwidth_pp / 100))**2 / 15))
    review_minutes = sum(180 if r["timeout"] else r["elapsed_s"] for r in rows) / (60*n)
    paid_minutes = review_minutes + overhead_min
    out += [f"Requested 95% half-width: {halfwidth_pp:g} percentage points. "
            f"Observed participant influence SD: {100*variation:.1f} percentage points. "
            f"Planning target: {target} participants in complete allocation blocks of 15.", "",
            f"Mean scored review time: {review_minutes:.1f} minutes/person. "
            f"Assumed paid onboarding, practice, breaks and debrief: {overhead_min:g} minutes/person.", ""]
    if hourly_rate is not None:
        out += [f"At {hourly_rate:g} currency units/hour, reserve approximately "
                f"{target*paid_minutes*hourly_rate/60:,.2f} currency units for reviewer time. "
                "Recruitment, coordination, analysis and inference use separate budgets.", ""]
    return out + ["This normal-approximation scenario fixes the development case mix and uses "
                  "participant-level ratio influence scores for the reconciliation minus raw contrast. "
                  "The projected half-width depends on the observed pilot variation. A broader case "
                  "population requires a design that also increases the number of cases. Confirm the "
                  "target in a prespecified design simulation before main-study enrollment.", ""]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", help="Path to the approved ClaimLoupe v1 JSON export")
    parser.add_argument("--halfwidth-pp", type=float, help="Target half-width in percentage points for a planning scenario")
    parser.add_argument("--hourly-rate", type=float, help="Compensation per hour in the coordinator's currency")
    parser.add_argument("--overhead-min", type=float, help="Paid minutes beyond scored reviews per person")
    args = parser.parse_args()
    if args.halfwidth_pp is not None and (not 0 < args.halfwidth_pp <= 100 or args.overhead_min is None):
        parser.error("planning requires a half-width in (0, 100] and --overhead-min")
    for value in (args.hourly_rate, args.overhead_min):
        if value is not None and (args.halfwidth_pp is None or not isfinite(value) or value < 0):
            parser.error("planning inputs must be finite, nonnegative, and accompanied by --halfwidth-pp")
    try:
        with open(args.export, encoding="utf-8") as source:
            rows = load_rows(json.load(source))
        print(report(rows))
        if args.halfwidth_pp is not None:
            print("\n".join(plan(rows, args.halfwidth_pp, args.hourly_rate, args.overhead_min)))
    except (OSError, ValueError, TypeError, AttributeError) as error:
        parser.exit(2, f"Analysis failed: {error}\n")


if __name__ == "__main__":
    main()
