"""Check the local ClaimLoupe HTTP server. --exercise is for a disposable database."""
import argparse
from http.cookiejar import CookieJar
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--port", default=5173, type=int)
parser.add_argument("--exercise", action="store_true",
                    help="Allocate one synthetic participant and withdraw it when done. Advances the allocation sequence.")
args = parser.parse_args()
base = f"http://127.0.0.1:{args.port}"
env = (Path(__file__).resolve().parents[1] / ".dev.vars").read_text()
match = re.search(r"^RESEARCH_KEY=([^\s#]+)", env, re.MULTILINE)
if not match:
    raise SystemExit("Expected a RESEARCH_KEY=... line in .dev.vars")
secret = match.group(1).strip("\"'")
opener = build_opener(ProxyHandler({}), NoRedirect(), HTTPCookieProcessor(CookieJar()))


def call(route, body=None, protected=False):
    headers = {"Accept": "application/json"}
    if protected:
        headers["Authorization"] = "Bearer " + secret
    if body is not None:
        headers["Content-Type"] = "application/json"
    data = None if body is None else json.dumps(body).encode()
    with opener.open(Request(base + route, data=data, headers=headers), timeout=30) as response:
        return json.load(response)


study = "/api/study"
research = "/api/research"
if call(study).get("stage") != "consent":
    raise SystemExit("Expected an open study with consent as the initial state.")
try:
    call(research)
except HTTPError as exc:
    if exc.code != 403:
        raise
else:
    raise SystemExit("Coordinator route unexpectedly allowed a request without a key.")
initial = call(research, protected=True)
print(f"Study is reachable. Coordinator authorization passed. Allocations: {len(initial['rows'])}.")
if args.exercise:
    if initial["rows"] or initial["closed"]:
        raise SystemExit("Use an empty, open, disposable local database for this exercise.")
    enrolled = False
    try:
        assert call(study, {"action":"consent","consent":True})["stage"] == "practice"
        enrolled = True
        assert call(study, {"action":"practice","response":"approve"})["stage"] == "ready"
        for ordinal in range(1, 7):
            task = call(study, {"action":"start","expectedOrdinal":ordinal})["task"]
            assert call(study)["task"]["deadline"] == task["deadline"]
            state = call(study, {"action":"submit","caseId":task["id"],"response":"approve","confidence":3})
            assert state["completed"] == ordinal
        assert state["stage"] == "complete"
        rows = call(research, protected=True)["rows"]
        assert len(rows) == 6 and all(r["status"] == "completed" for r in rows)
    finally:
        if enrolled:
            call(study, {"action":"withdraw"})
    assert call(research, protected=True)["rows"] == []
    print("Practice, six saved decisions, deadline resume, coordinator counts and withdrawal passed.")
