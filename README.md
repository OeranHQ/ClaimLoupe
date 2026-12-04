# ClaimLoupe

ClaimLoupe is an Oeran Research project for studying how people review AI-generated operational reports. It compares three ways of showing evidence for the same claim: raw records, author-selected rows, and independently reconciled totals.

This repository contains a runnable demonstration with purpose-built synthetic records, a timed review session, a coordinator dashboard, and the analysis tools. The public demo corpus is separate from the frozen research corpus. Pilot findings will require consented human review.

## Run locally

Use Node.js 24 LTS with npm. Python 3.11 or later is needed for analysis and the HTTP smoke check.

```sh
node scripts/setup-local.mjs
npm run dev -- --host 127.0.0.1
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) or the URL printed by Vite. The setup script installs locked dependencies, builds the application, and applies the migrations to a local database. It generates a coordinator key in the ignored `.dev.vars` file. Use that key at `/research` to inspect and export demo sessions. The local demo needs no model API key or cloud account.

| Path | Purpose |
| --- | --- |
| `/` | Project overview and worked example |
| `/review` | Untimed practice followed by six three-minute reviews |
| `/protocol` | Study methods, analysis script, and data dictionary |
| `/research` | Key-protected dashboard for session monitoring, withdrawal, and export |

Use a fresh local database for each disposable workshop. Keep demo exports separate from consented research data. The repository contains no participant records, frozen cases or keys, private rehearsals, or live deployment configuration.

## Verify

```sh
npm run build
node --test tests/review-api.test.mjs
python3 -m unittest discover -s research
python3 scripts/smoke-local.py
```

The HTTP check requires a running local app. Add `--exercise` on a disposable database to complete and withdraw a synthetic session. See the [pilot protocol](research/protocol.md) and [export data dictionary](research/data-dictionary.md) for the study design and analysis format.
