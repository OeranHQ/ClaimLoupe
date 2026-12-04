# ClaimLoupe decision export · v1

The coordinator downloads a JSON object with integer `version`, boolean `closed` and a `rows` array after closing and anonymizing the study. Each row represents one scored assignment for a consented, retained participant. Practice is excluded. A participant may have unfinished assignments. The protected dashboard can show provisional counts before closure.

| Field | Meaning |
| --- | --- |
| participant_key | Random export pseudonym. Used to group repeated assignments when estimating uncertainty. Distinct from a session credential or withdrawal code. |
| case_id | Versioned study case identifier, repeated across different reviewers by design. |
| split | `development` or `held-out`. The pilot allocates development cases. |
| origin | `correct`, `natural` or `seeded`, according to the case's adjudicated provenance. |
| truth | Boolean correctness of the report, adjudicated independently from human decisions. |
| condition | `raw` for records only, `author` for author-selected evidence plus records, `independent` for reconciliation plus records. |
| response | `approve` or `reject` on a completed review. Null when unresolved. |
| confidence | Self-rated confidence from 1 through 5 on a completed review. Null when unresolved. |
| elapsed_s | Seconds from first display to verdict, capped at the 180-second deadline. Timeouts represent the full review window. May be null for unfinished work. |
| timeout | Boolean, true only when the displayed task expired without a valid submission. |
| status | `assigned` before first display, `open` after first display without final judgment, `completed` after a valid answer, `timeout` after expiry. At closure, unfinished work remains unresolved. |
| evidence_hash | Version hash identifying the case material shown or allocated in this condition. |
| checker_response | `approve` or `reject` from the numerical checker applied to the structured claim and independent record summaries. |
| first_display_at, decided_at | Timing fields used internally. Exact event times are withheld in the approved export. |

The analysis groups on `participant_key` and `case_id`. The pair must be unique. `status` identifies unresolved work. An absent decision must never be interpreted as rejection. See the pilot protocol for release permissions and denominator rules.
