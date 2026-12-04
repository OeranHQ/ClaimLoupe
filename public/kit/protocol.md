# ClaimLoupe pilot protocol · v1

## Research question

When reviewing an operational report, does seeing independently reconciled totals change the fraction of wrong reports people approve? A useful evidence method should also preserve approval of accurate reports and allow reviewers to finish within three minutes.

## Status and scope

This release supplies the study software, an independent public demo corpus and a prospective pilot protocol. Use demo sessions to exercise the workflow. The descriptions of research cases and recruitment below apply to the proposed human study. Human comprehension, completion times, recruitment feasibility and efficacy require consented reviewer data. The pilot is designed for 6–8 people who regularly interpret operational reports. Bound conclusions to the recruited population and these synthetic tasks. Record achieved recruitment and reasons for any early stop.

## Prepare the pilot

1. Assign a coordinator, an analyst and a second person to check cases. The coordinator may also handle analysis. Record the release commit, case/evidence version, consent wording, collection window, currency and compensation terms before invitations.
2. Check every development claim against the metric definition and raw rows. Compare the hand calculation with the SQL adjudication and look for alternate reasonable interpretations. Quarantine ambiguous cases before assignment and version any change. Practice is excluded from scoring.
3. Recruit reviewers with relevant operational reporting experience. Keep invitations, contact details, eligibility and payment records in a restricted coordinator system. The review form requires no personal details. Do not copy these fields into the analysis dataset.
4. Open participant access for the intended reviewers under the deployment's access settings. Keep researcher credentials with the coordinator. Test consent, resumption, expiration, closure and export in a separate disposable study before collecting participants. Closure ends data collection for that instance.
5. Agree on a total booking length, hourly rate and payment procedure before recruitment. Six scored tasks allow up to 18 minutes of timed work. Also reserve paid time for consent, practice, the debrief and any waiting. Pay according to the stated terms even when a reviewer times out. Record recruitment and analysis labor separately from payment and inference spend.

## Run a session

Ask each reviewer to use their own browser session. Explain the research purpose, what is collected, how to withdraw, and when anonymization occurs. After consent, ask them to retain their withdrawal code privately. A coordinator can use it before closure if the participant loses browser access.

Begin with the untimed practice task. Ask “Which rows or totals led you to approve or reject this report?” Invite a verbal explanation without names or client details. Log aggregate comprehension issues separately from the research export. Use practice to clarify the controls. Give no hints on scored claims and no feedback between scored tasks.

Each participant receives six distinct development cases, two in each evidence condition. Every condition exposes the same report and raw records for a given case. The author and independent panels share a layout. Three consecutive allocations rotate evidence across a matched case set. A complete block of 15 allocations balances all 30 cases across all three conditions. A pilot of 6–8 reviewers necessarily gives partial coverage. Keep the allocation order. Do not reassign a difficult case or replace a timeout.

First display starts a 180-second server timer. A submitted decision includes approve/reject and confidence from 1 to 5. Refreshing preserves the assignment and deadline. A timeout is unresolved. Record broad recruitment, comprehension and timing issues in an operational log without linking identifiable remarks to an exported row.

## Close and release

Before closure, announce the withdrawal cutoff to participants within the previously agreed terms. Process withdrawals through the review session or coordinator using the participant's code. Check for ongoing sessions. Use the protected researcher workspace to close and anonymize after the cutoff. Keep the original approved export read-only and record its SHA-256 digest, extraction time and software version. Exact participant contact, withdrawal codes, session credentials, notes and identifiable free text stay outside the export.

Release only the audiences and uses covered by the actual consent terms. Store aggregate outputs with the approved export and the analysis version. Small cohorts may be recognizable from scheduling context, even with pseudonyms. Use restricted access and follow the agreed retention period. Suppress externally shared breakdowns when covered individuals could be recognized.

## Analysis rules

- Analyze one row per assigned participant and case. Include every eligible scored allocation in its original arm. Consent withdrawals are removed before closure. Do not exclude timeouts, unstarted tasks or low-confidence answers. Reject duplicate participant/case rows and invalid outcome encodings for investigation.
- Primary outcome per condition is false approvals divided by assigned wrong reports. Compare reconciliation minus raw, author minus raw and reconciliation minus author as percentage-point differences. Prespecify reconciliation minus raw as the main-study primary contrast. Negative differences favor the first condition only if coverage and correct-report performance are acceptable.
- Report false rejections divided by assigned correct reports, timeouts divided by all assignments, unfinished assignments, completed coverage and accuracy among completed reviews. Report median elapsed seconds and mean confidence among completed reviews. Report natural and deliberately seeded errors separately.
- Count all unresolved wrong assignments as approvals for the upper sensitivity bound. A zero denominator is undefined. Display the numerator and denominator alongside each rate.
- For descriptive 95% intervals on false approval rates and differences, resample participants and cases independently with replacement. Weight each observed intersection by its two cluster multiplicities and retain arm assignments. Use 2,000 replicates, fixed seed 5813 and nearest-rank percentile limits. Suppress when a contributing arm has fewer than two people or two wrong cases or when fewer than 90% of replicates have valid denominators. Report an interval as “uninformative” if any contributing arm approved all or none of its assigned wrong reports, or if the two percentile limits coincide. Apply this rule to individual rates and pairwise differences. Resampling a constant approval indicator cannot estimate uncertainty about outcomes absent from the sample. Show the observed counts, rates and differences even when their intervals are unavailable.
- Compare always-approve and the automatic numerical checker on exactly the same assigned case mix as each human arm. Both baselines return a verdict on every eligible report with a supported checker result. Treat checker performance as a boundary on the structured tasks.
- Analyze development and any future held-out results separately. The proposed usability pilot allocates development cases only. Freeze the metric, eligibility, exclusions, primary contrast, error-origin handling, sensitivity analysis, precision target, evidence snapshot versions and protocol commit before enabling a held-out run. Log deviations with dates and reasons. Never tune adjudications to held-out response patterns.

## Reproduce the report

Download the approved JSON export after closure and the provided Python script. Run with Python 3.8 or newer. It uses the standard library and makes no network requests.

```sh
python3 analyze.py claimloupe-decisions.json > claimloupe-report.md
```

A report with zero eligible rows contains no human outcome estimates. During collection, the coordinator dashboard is provisional and can change as incomplete reviews expire or participants withdraw.

## Decide whether to proceed

Debrief 6–8 reviewers about metric comprehension, the sufficiency of three minutes and the mechanics of the form. Record how many invitations yielded eligible, consenting, completing reviewers. Review timed-out and unfinished work by arm. Resolve recurring interpretation issues and repeat the pilot on a new version if the wording or evidence changes. State the observation and the change together. Pooling incompatible versions requires a prespecified analysis.

Before a main study, specify the smallest practically meaningful reduction in false approvals and acceptable losses in correct approvals and coverage. If recruitment is feasible, estimate precision and cost using pilot timings and between-person variation. The optional scenario below assumes a five-percentage-point half-width, ten extra paid minutes and 25 currency units per hour. Replace these illustrative inputs with agreed targets, measured overhead and local rates.

```sh
python3 analyze.py claimloupe-decisions.json --halfwidth-pp 5 --overhead-min 10 --hourly-rate 25 > claimloupe-plan.md
```

The scenario requires at least six fully resolved pilot schedules. It estimates participant variation in the reconciliation-minus-raw false approval contrast, conditional on the observed task mix, and rounds enrollment up to a full allocation block. Confirm the proposed sample with simulation that varies both reviewers and cases. Include recruitment attrition, coordination, analysis and inference as separate budget lines. If the pilot cannot support a stable estimate, document the missing information and retain pilot status. Do not make a population efficacy claim from a usability pilot.
