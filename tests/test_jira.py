"""Jira: the REST client, settings, plans, the watcher's flow, the hub's routes, and one real run end to end.

A small Jira stand-in (REST API v2, the parts Dcode uses) runs in-process; the real thing is for the owner to try.
"""

from __future__ import annotations

import base64
import json
import os
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest
from conftest import req
from test_trace import Model, text, tools_

from dcode import headless, jira

REPO = Path(__file__).parent.parent
ME = {"accountId": "acc-me", "name": "ramtin", "displayName": "Ramtin"}
OTHER = {"accountId": "acc-other", "name": "sara", "displayName": "Sara"}


class FakeJira:
    """Issues, sub-tasks, comments and a To Do → In Progress → Done workflow, in memory."""

    def __init__(self, cloud_only=False):
        self.issues: dict[str, dict] = {}
        self.comments: dict[str, list[dict]] = {}
        self.requests: list[tuple[str, str, dict | None]] = []
        self.auth: list[str] = []
        self.cloud_only = cloud_only  # /search is gone (like Jira Cloud): only /search/jql answers
        self.next_comment = 100
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def _reply(self, status, payload=None):
                data = json.dumps(payload if payload is not None else {}).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _handle(self, method):
                parts = urlsplit(self.path)
                length = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(length)) if length else None
                with fake.lock:
                    fake.requests.append((method, parts.path, body))
                    fake.auth.append(self.headers.get("Authorization") or "")
                    status, payload = fake.route(method, parts.path, parse_qs(parts.query), body)
                self._reply(status, payload)

            def do_GET(self):
                self._handle("GET")

            def do_POST(self):
                self._handle("POST")

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()

    def add(self, key, summary, kind="Task", description="", subtask=False, parent=""):
        self.issues[key] = {"key": key, "fields": {
            "summary": summary, "description": description, "created": "2026-11-19T10:00:00.000+0000",
            "issuetype": {"name": "Sub-task" if subtask else kind, "subtask": subtask},
            "status": {"name": "To Do", "statusCategory": {"key": "new"}},
            "project": {"key": key.split("-")[0]}, "parent": {"key": parent} if parent else None}}
        self.comments.setdefault(key, [])

    def say(self, key, body, author=ME):
        self.next_comment += 1
        self.comments[key].append({"id": str(self.next_comment), "body": body, "author": author})

    def status(self, key):
        return self.issues[key]["fields"]["status"]["name"]

    def route(self, method, path, query, body):
        if path == "/rest/api/2/myself":
            return 200, ME
        if path in ("/rest/api/2/search", "/rest/api/2/search/jql"):
            if self.cloud_only and path.endswith("/search"):
                return 410, {"errorMessages": ["This API has been removed."]}
            found = [i for i in self.issues.values() if i["fields"]["status"]["statusCategory"]["key"] != "done"]
            return 200, {"issues": found}
        if path.startswith("/rest/api/2/project/"):
            return 200, {"issueTypes": [{"id": "10001", "name": "Task", "subtask": False},
                                        {"id": "10003", "name": "Sub-task", "subtask": True}]}
        if path == "/rest/api/2/issue" and method == "POST":
            fields = body["fields"]
            project = fields["project"]["key"]
            key = f"{project}-{len([k for k in self.issues if k.startswith(project + '-')]) + 1}"
            self.add(key, fields["summary"], description=fields.get("description", ""), subtask=True,
                     parent=fields["parent"]["key"])
            return 201, {"key": key, "id": "1"}
        match = re.fullmatch(r"/rest/api/2/issue/([A-Z0-9_-]+)(/comment|/transitions)?", path)
        if not match or match.group(1) not in self.issues:
            return 404, {"errorMessages": ["Issue does not exist"]}
        key, tail = match.group(1), match.group(2)
        if tail == "/comment" and method == "GET":
            return 200, {"comments": self.comments[key]}
        if tail == "/comment":
            self.say(key, body["body"])
            return 201, {"id": str(self.next_comment)}
        if tail == "/transitions" and method == "GET":
            return 200, {"transitions": [
                {"id": "21", "name": "Start", "to": {"name": "In Progress", "statusCategory": {"key": "indeterminate"}}},
                {"id": "31", "name": "Finish", "to": {"name": "Done", "statusCategory": {"key": "done"}}}]}
        if tail == "/transitions":
            name, category = {"21": ("In Progress", "indeterminate"), "31": ("Done", "done")}[body["transition"]["id"]]
            self.issues[key]["fields"]["status"] = {"name": name, "statusCategory": {"key": category}}
            return 204, None
        return 200, self.issues[key]


@pytest.fixture
def fake(isolated):
    server = FakeJira()
    yield server
    server.close()


def _connect(fake, folder, **extra):
    return jira.save_settings({"url": fake.url, "token": "pat-secret", "folders": {"OPS": str(folder)}, "enabled": True,
                               **extra})


class Runs:
    """A stand-in for `dcode run`: answers by kind, and remembers every prompt."""

    def __init__(self, plan="- Add the config | write app.conf\n- Restart it | systemctl restart app", codes=None):
        self.plan, self.codes, self.prompts = plan, list(codes or []), []

    def __call__(self, kind, issue, prompt, folder, mode, log_path):
        self.prompts.append((kind, mode, folder, prompt))
        log_path.write_text(f"{kind} log\n")
        if kind == "plan":
            return 0, self.plan
        return (self.codes.pop(0) if self.codes else 0), f"Did step {len(self.prompts) - 1}."


# --- client --------------------------------------------------------------------------------------

def test_client_signs_in_both_ways_and_learns_which_search_this_jira_has(isolated):
    cloud = FakeJira(cloud_only=True)
    try:
        cloud.add("OPS-1", "Fix nginx")
        bearer = jira.JiraClient({"url": cloud.url, "token": "pat"})
        assert [i["key"] for i in bearer.search("project = OPS")] == ["OPS-1"]
        assert [p for _, p, _ in cloud.requests[-2:]] == ["/rest/api/2/search", "/rest/api/2/search/jql"]
        bearer.search("project = OPS")
        assert cloud.requests[-1][1] == "/rest/api/2/search/jql"  # remembered, no second refusal
        assert cloud.auth[-1] == "Bearer pat"
        jira.JiraClient({"url": cloud.url, "auth": "basic", "user": "me@example.com", "token": "tok"}).myself()
        assert cloud.auth[-1] == "Basic " + base64.b64encode(b"me@example.com:tok").decode()
    finally:
        cloud.close()


def test_client_errors_read_like_sentences(fake):
    client = jira.JiraClient({"url": fake.url, "token": "t"})
    with pytest.raises(jira.JiraError, match="Jira answered 404: Issue does not exist"):
        client.issue("OPS-404")
    with pytest.raises(jira.JiraError, match="Can't reach Jira"):
        jira.JiraClient({"url": "http://127.0.0.1:9", "token": "t"}, timeout=2).myself()


def test_rich_text_descriptions_become_plain_text():
    doc = {"type": "doc", "content": [{"type": "paragraph", "content": [{"type": "text", "text": "nginx 502"}]},
                                      {"type": "paragraph", "content": [{"type": "text", "text": "since Monday"}]}]}
    assert jira._text(doc) == "nginx 502\nsince Monday\n"


# --- settings and plans -------------------------------------------------------------------------------

def test_settings_are_checked_and_the_token_never_comes_back(isolated, tmp_path):
    with pytest.raises(jira.JiraError, match="https://"):
        jira.save_settings({"url": "jira.local"})
    with pytest.raises(jira.JiraError, match="address and a token"):
        jira.save_settings({"enabled": True, "url": "https://jira.example.com"})
    with pytest.raises(jira.JiraError, match="doesn't exist"):
        jira.save_settings({"folders": {"OPS": str(tmp_path / "nope")}})
    with pytest.raises(jira.JiraError, match="accept_edits"):
        jira.save_settings({"mode": "manual"})
    jira.save_settings({"url": "https://jira.example.com/", "token": "pat-secret", "folders": {"ops": str(tmp_path)}})
    shown = jira.public_settings()
    assert "pat-secret" not in json.dumps(shown) and shown["token_set"] and shown["url"] == "https://jira.example.com"
    assert shown["folders"] == {"OPS": str(tmp_path.resolve())}
    jira.save_settings({"token": "••••cret", "interval": 5})  # a masked token keeps the saved one
    assert jira.load_settings()["token"] == "pat-secret" and jira.load_settings()["interval"] == jira.MIN_INTERVAL
    assert oct(os.stat(jira._settings_file()).st_mode & 0o777) == "0o600"


def test_plans_are_read_from_list_lines_only():
    answer = ("Here is the plan:\n1. **Add the upstream** | edit nginx.conf, `nginx -t` passes\n"
              "- Reload nginx\n* | no title\nnot a list line\n2) Check | curl returns 200")
    assert jira.parse_plan(answer) == [
        {"summary": "Add the upstream", "detail": "edit nginx.conf, 'nginx -t' passes"},
        {"summary": "Reload nginx", "detail": ""}, {"summary": "Check", "detail": "curl returns 200"}]
    assert jira.parse_plan("I can't plan this.") == []
    assert len(jira.parse_plan("\n".join(f"- step {n}" for n in range(20)))) == jira.MAX_SUBTASKS


# --- the watcher's flow ----------------------------------------------------------------------------------

def test_a_new_issue_is_planned_into_subtasks_and_waits_for_your_go(fake, tmp_path):
    fake.add("OPS-1", "Old ticket")
    _connect(fake, tmp_path)
    runs = Runs()
    watcher = jira.JiraWatcher(runner=runs)
    assert watcher.poll() == []  # what was there before connecting is not "new"
    assert jira.get_issue("OPS-1")["state"] == "existing" and not watcher.busy()

    fake.add("OPS-2", "Deploy app config", kind="Bug", description="The app needs app.conf on the server.")
    fake.add("OPS-3", "A sub-task", subtask=True, parent="OPS-1")
    assert watcher.poll() == ["OPS-2"]  # sub-tasks never trigger anything
    assert watcher.run_next() == ("OPS-2", "plan") and watcher.run_next() is None
    kind, mode, folder, prompt = runs.prompts[0]
    assert (kind, mode, folder) == ("plan", "plan", str(tmp_path.resolve()))
    assert "OPS-2 (Bug): Deploy app config" in prompt and "app.conf on the server" in prompt and "change nothing" in prompt
    issue = jira.get_issue("OPS-2")
    assert issue["state"] == "planned" and [s["key"] for s in issue["subtasks"]] == ["OPS-4", "OPS-5"]
    assert fake.issues["OPS-4"]["fields"]["parent"] == {"key": "OPS-2"}
    assert fake.issues["OPS-4"]["fields"]["summary"] == "Add the config"
    plan_comment = fake.comments["OPS-2"][-1]["body"]
    assert plan_comment.startswith(jira.COMMENT_PREFIX) and "OPS-4 Add the config" in plan_comment and "dcode go" in plan_comment
    assert len(runs.prompts) == 1  # planned, nothing done yet

    # Dcode's own comment says the go word: it must not start anything. Neither may someone else's comment.
    fake.say("OPS-2", "dcode go", author=OTHER)
    watcher.poll()
    assert jira.get_issue("OPS-2")["state"] == "planned" and not watcher.busy()
    fake.say("OPS-2", "Looks right. Dcode go!")
    watcher.poll()
    assert jira.get_issue("OPS-2")["state"] == "queued" and watcher.status()["queued"] == [{"key": "OPS-2", "kind": "work"}]

    assert watcher.run_next() == ("OPS-2", "work")
    work = [p for p in runs.prompts if p[0] == "work"]
    assert [p[1] for p in work] == ["auto", "auto"]
    assert "Do subtask 1 now, and only that one: Add the config" in work[0][3] and "1. [done] OPS-4" in work[1][3]
    issue = jira.get_issue("OPS-2")
    assert issue["state"] == "done" and all(s["state"] == "done" for s in issue["subtasks"])
    assert fake.status("OPS-4") == fake.status("OPS-5") == "Done" and fake.status("OPS-2") == "To Do"  # the parent is yours to close
    assert "Did step 1." in fake.comments["OPS-4"][-1]["body"]
    assert "All 2 subtask(s) are done" in fake.comments["OPS-2"][-1]["body"]
    assert [r["status"] for r in issue["runs"]] == ["ok", "ok", "ok"]
    assert jira.read_log("OPS-2", issue["runs"][0]["id"]) == "plan log\n"


def test_a_failed_subtask_stops_the_work_and_says_why(fake, tmp_path):
    _connect(fake, tmp_path, mode="accept_edits", close_parent=True)
    watcher = jira.JiraWatcher(runner=Runs(codes=[0, 3]))
    watcher.poll()
    fake.add("OPS-1", "Two steps")
    watcher.poll()
    watcher.run_next()
    watcher.ask("OPS-1", "work")
    watcher.run_next()
    issue = jira.get_issue("OPS-1")
    assert issue["state"] == "failed" and [s["state"] for s in issue["subtasks"]] == ["done", "failed"]
    assert "needed approval" in issue["note"] and "needed approval" in fake.comments["OPS-1"][-1]["body"]
    assert fake.status("OPS-1") == "To Do"  # close_parent only closes an issue whose work all finished
    # Started again, it picks up where it stopped.
    runs = Runs()
    watcher._runner = runs
    watcher.ask("OPS-1", "work")
    watcher.run_next()
    assert len(runs.prompts) == 1 and jira.get_issue("OPS-1")["state"] == "done" and fake.status("OPS-1") == "Done"


def test_work_needs_a_plan_and_a_folder(fake, tmp_path):
    jira.save_settings({"url": fake.url, "token": "t", "enabled": True})
    watcher = jira.JiraWatcher(runner=Runs())
    watcher.poll()
    fake.add("WEB-1", "No folder for this project")
    watcher.poll()
    with pytest.raises(jira.JiraError, match="no plan yet"):
        watcher.ask("WEB-1", "work")
    watcher.run_next()  # planned from the text alone, in an empty folder of its own
    assert jira.get_issue("WEB-1")["state"] == "planned"
    with pytest.raises(jira.JiraError, match="add its folder"):
        watcher.ask("WEB-1", "work")


def test_an_unreadable_plan_and_a_jira_without_subtasks(fake, tmp_path):
    _connect(fake, tmp_path, subtasks=False)
    watcher = jira.JiraWatcher(runner=Runs(plan="Sorry, I need more detail."))
    watcher.poll()
    fake.add("OPS-1", "Vague")
    watcher.poll()
    watcher.run_next()
    assert jira.get_issue("OPS-1")["state"] == "plan_failed"
    watcher._runner = Runs()
    watcher.ask("OPS-1", "plan")
    watcher.run_next()
    issue = jira.get_issue("OPS-1")
    assert issue["state"] == "planned" and [s["key"] for s in issue["subtasks"]] == ["", ""]  # kept in Dcode only
    assert not [k for k in fake.issues if k != "OPS-1"]


def test_requests_from_the_terminal_and_a_hub_restart(fake, tmp_path):
    _connect(fake, tmp_path)
    watcher = jira.JiraWatcher(runner=Runs())
    watcher.poll()
    fake.add("OPS-1", "Planned before")
    watcher.poll()
    watcher.run_next()
    assert jira.request("OPS-1", "work") and not jira.request("../etc", "work")
    watcher._take_requests()
    assert jira.get_issue("OPS-1")["state"] == "queued"
    # The hub went away mid-work: on the next start the issue is "stopped", not "working" forever.
    jira.update_issue("OPS-1", state="working")
    jira.JiraWatcher()._settle()
    assert jira.get_issue("OPS-1")["state"] == "stopped"
    assert jira.counts() == {"waiting": 0, "active": 0, "new": 0}


def test_an_unreachable_jira_is_noted_not_fatal(isolated, tmp_path):
    jira.save_settings({"url": "http://127.0.0.1:9", "token": "t", "enabled": True})
    watcher = jira.JiraWatcher(runner=Runs(), client=lambda s: jira.JiraClient(s, timeout=2))
    assert watcher.poll() == [] and "Can't reach Jira" in jira.load_state()["last_error"]


# --- the hub ------------------------------------------------------------------------------------------------

def test_hub_routes(stack, isolated, tmp_path):
    fake = FakeJira()
    try:
        status, data, _ = req(stack, "GET", "/api/jira")
        assert status == 200 and data["settings"]["token_set"] is False and data["issues"] == []
        status, data, _ = req(stack, "PUT", "/api/jira/settings", {"url": "nope"})
        assert status == 400 and "https://" in data["error"]
        status, data, _ = req(stack, "POST", "/api/jira/test", {"url": fake.url, "token": "pat-secret"})
        assert data == {"ok": True, "me": {"name": "Ramtin", "account_id": "acc-me", "login": "ramtin", "email": ""},
                        "matches": 0}
        status, data, _ = req(stack, "PUT", "/api/jira/settings", {"url": fake.url, "token": "pat-secret",
                                                                     "folders": {"OPS": str(tmp_path)}})
        assert status == 200 and "token" not in data and data["token_set"]
        status, body, _ = req(stack, "GET", "/api/jira")
        assert "pat-secret" not in json.dumps(body)
        status, data, _ = req(stack, "POST", "/api/jira/issues/OPS-9/work")
        assert status == 400 and "Issue does not exist" in data["error"]
        assert req(stack, "GET", "/api/jira/issues/OPS-9")[0] == 404
    finally:
        fake.close()


# --- end to end: the real `dcode run`, a scripted model, the Jira stand-in -----------------------------------

def test_answer_file_holds_the_final_answer(tmp_path):
    model = Model(text("- One step | do it"))
    try:
        env = {k: v for k, v in os.environ.items() if not k.startswith(("DCODE_", "CODE_ONE_"))}
        env.update({"PYTHONPATH": str(REPO), "DCODE_HOME": str(tmp_path / "home"), "DCODE_BASE_URL": model.url,
                    "DCODE_API_KEY": "sk-test", "DCODE_MODEL": "mock-model", "BROWSER": "true"})
        import subprocess

        run = subprocess.run([sys.executable, "-m", "dcode", "run", "--mode", "plan", "--answer-file", "a.txt", "plan it"],
                             cwd=tmp_path, env=env, capture_output=True, text=True, timeout=120)
        assert run.returncode == 0, run.stdout + run.stderr
        assert (tmp_path / "a.txt").read_text() == "- One step | do it\n"
    finally:
        model.close()
    assert "--answer-file" in headless.USAGE


def test_end_to_end_with_dcode_run(fake, tmp_path, isolated):
    project = tmp_path / "project"
    project.mkdir()
    model = Model(text("- Write the greeting | create hello.txt containing hi"),
                  tools_(("write_file", {"path": "hello.txt", "content": "hi\n"})), text("Created hello.txt with hi."))
    try:
        _connect(fake, project, mode="accept_edits")
        env = {k: v for k, v in os.environ.items() if not k.startswith(("DCODE_", "CODE_ONE_"))}
        env.update({"PYTHONPATH": str(REPO), "DCODE_HOME": str(tmp_path / "agent-home"), "DCODE_BASE_URL": model.url,
                    "DCODE_API_KEY": "sk-test", "DCODE_MODEL": "mock-model", "BROWSER": "true"})
        watcher = jira.JiraWatcher(env=env)
        watcher.poll()
        fake.add("OPS-1", "Say hi", description="Put a greeting file in the project.")
        watcher.poll()
        watcher.run_next()
        issue = jira.get_issue("OPS-1")
        assert issue["state"] == "planned", jira.read_log("OPS-1", issue["runs"][-1]["id"])
        assert not (project / "hello.txt").exists()  # planning changes nothing
        watcher.ask("OPS-1", "work")
        watcher.run_next()
        issue = jira.get_issue("OPS-1")
        assert issue["state"] == "done", jira.read_log("OPS-1", issue["runs"][-1]["id"])
        assert (project / "hello.txt").read_text() == "hi\n"
        assert fake.status("OPS-2") == "Done" and "Created hello.txt with hi." in fake.comments["OPS-2"][-1]["body"]
        assert "Planned by Dcode for OPS-1" in fake.issues["OPS-2"]["fields"]["description"]
    finally:
        model.close()
