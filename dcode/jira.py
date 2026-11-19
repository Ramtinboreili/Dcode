"""Jira: watch your Jira for new issues, plan each one into subtasks, and do them when you say so.

The per-user hub runs a :class:`JiraWatcher` next to the scheduler. Every ``interval`` seconds it
runs your JQL (by default: unresolved issues assigned to you). An issue that shows up after you
connected Jira is *new*: Dcode plans it with an unattended ``dcode run --mode plan`` in the
project's folder (it reads, never changes), turns the answer into subtasks and, unless you turned
that off, creates them in Jira under the issue. Then it waits.

Nothing is changed in your project until you say *go*: the **Start work** button in the web UI,
``/jira go KEY`` in the terminal, or a comment on the issue, written from your own Jira account,
that contains your go word (``dcode go``). Each subtask then gets its own ``dcode run`` in the
work mode you picked; a finished subtask is moved to Done in Jira with Dcode's report as a
comment. A failed one stops the work and says why on the issue.

Settings, including the token, live in ``~/.dcode/jira/settings.json`` (0600) and are yours
alone: nothing in a project folder can change them, and the token is never sent back to a UI.
Standard library only (the hub stays light). REST API v2, so it works with Jira Data Center /
Server (a personal access token) and Jira Cloud (your email and an API token).
"""

from __future__ import annotations

import base64
import json
import os
import re
import signal
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Any

from .config import home_dir, write_private_json

WORK_MODES = ("accept_edits", "auto")    # plan mode can't change anything, manual would deny everything
AUTH_KINDS = ("bearer", "basic")
DEFAULT_JQL = "assignee = currentUser() AND resolution = Unresolved ORDER BY created DESC"
DEFAULT_GO_WORD = "dcode go"
MIN_INTERVAL, DEFAULT_INTERVAL = 30, 120
DEFAULT_TIMEOUT, MAX_TIMEOUT = 3600, 24 * 3600
MAX_SUBTASKS = 8
KEEP_ISSUES = 200
TICK = 2.0                       # seconds between checks for requests from the UI or the terminal
COMMENT_PREFIX = "Dcode: "       # every comment Dcode writes starts with this, so it never reads its own as a go
MAX_DESCRIPTION = 4000           # characters of the issue's description put in a prompt
MAX_REPORT = 3000                # characters of a report put in a Jira comment

# What Dcode is doing with an issue. "existing" issues were there before Jira was connected:
# nothing happens to them unless you ask.
STATES = ("existing", "new", "planning", "planned", "plan_failed", "queued", "working", "done", "failed",
          "stopped", "dismissed")
ACTIVE = ("planning", "queued", "working")

DEFAULTS: dict[str, Any] = {
    "enabled": False, "url": "", "auth": "bearer", "user": "", "token": "", "jql": DEFAULT_JQL, "types": [],
    "folders": {}, "interval": DEFAULT_INTERVAL, "subtasks": True, "mode": "auto", "go_word": DEFAULT_GO_WORD,
    "close_parent": False, "done_status": "", "verify": True, "ca_file": "", "timeout": DEFAULT_TIMEOUT,
}


class JiraError(RuntimeError):
    """A Jira request that failed; the text is for the user."""

    def __init__(self, message: str, status: int = 0) -> None:
        super().__init__(message)
        self.status = status


# --- files --------------------------------------------------------------------------------------

def jira_dir() -> Path:
    return home_dir() / "jira"


def _settings_file() -> Path:
    return jira_dir() / "settings.json"


def _issues_file() -> Path:
    return jira_dir() / "issues.json"


def _requests_dir() -> Path:
    return jira_dir() / "requests"


def _log_dir(key: str) -> Path:
    return jira_dir() / "logs" / clean_key(key)


def clean_key(text: Any) -> str:
    """An issue key (PROJ-123), or '' for anything else: keys become file names."""
    key = str(text or "").strip().upper()
    return key if re.fullmatch(r"[A-Z][A-Z0-9_]{0,30}-\d{1,9}", key) else ""


def _read_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


# --- settings -----------------------------------------------------------------------------------

def load_settings() -> dict[str, Any]:
    data = _read_json(_settings_file(), {})
    return {**DEFAULTS, **(data if isinstance(data, dict) else {})}


def public_settings(settings: dict[str, Any] | None = None) -> dict[str, Any]:
    """Settings as a UI may see them: the token only as 'is there one'."""
    settings = settings or load_settings()
    return {**{k: v for k, v in settings.items() if k != "token"}, "token_set": bool(settings.get("token"))}


def clean_settings(data: dict[str, Any], previous: dict[str, Any] | None = None) -> dict[str, Any]:
    """Merge a change into the saved settings, checking each field. Raises JiraError with a readable reason."""
    out = {**DEFAULTS, **(previous or {})}
    if "url" in data:
        url = str(data.get("url") or "").strip().rstrip("/")
        if url and not re.match(r"^https?://[^\s/]+", url):
            raise JiraError("The Jira address starts with https:// (or http://), for example https://jira.example.com")
        out["url"] = url
    if "auth" in data:
        if data["auth"] not in AUTH_KINDS:
            raise JiraError("Sign in with a personal access token ('bearer') or a user and token ('basic').")
        out["auth"] = data["auth"]
    for key in ("user", "jql", "go_word", "done_status", "ca_file"):
        if key in data:
            out[key] = " ".join(str(data.get(key) or "").split())
    if data.get("token") and "•" not in str(data["token"]):  # a masked value means "keep the one you have"
        out["token"] = str(data["token"]).strip()
    if data.get("clear_token"):
        out["token"] = ""
    for key in ("enabled", "subtasks", "close_parent", "verify"):
        if key in data:
            out[key] = bool(data[key])
    if "types" in data:
        raw = data["types"]
        items = raw.split(",") if isinstance(raw, str) else raw if isinstance(raw, list) else []
        out["types"] = [" ".join(str(t).split()) for t in items if str(t).strip()][:20]
    if "folders" in data:
        folders = data["folders"] if isinstance(data["folders"], dict) else {}
        cleaned = {}
        for project, folder in folders.items():
            project = str(project or "").strip().upper()
            folder = str(folder or "").strip()
            if not project or not folder:
                continue
            if project != "*" and not re.fullmatch(r"[A-Z][A-Z0-9_]{0,30}", project):
                raise JiraError(f"'{project}' isn't a Jira project key (like OPS), or * for every other project.")
            path = Path(folder).expanduser()
            if not path.is_dir():
                raise JiraError(f"The folder {folder} doesn't exist.")
            cleaned[project] = str(path.resolve())
        out["folders"] = cleaned
    if "mode" in data:
        if data["mode"] not in WORK_MODES:
            raise JiraError("Work runs unattended: pick accept_edits (edit files only) or auto (also run commands).")
        out["mode"] = data["mode"]
    for key, low, high, default in (("interval", MIN_INTERVAL, 24 * 3600, DEFAULT_INTERVAL),
                                    ("timeout", 60, MAX_TIMEOUT, DEFAULT_TIMEOUT)):
        if key in data:
            try:
                out[key] = min(high, max(low, int(data[key])))
            except (TypeError, ValueError):
                out[key] = default
    if not out["jql"]:
        out["jql"] = DEFAULT_JQL
    if out["enabled"] and not (out["url"] and out["token"]):
        raise JiraError("Give the Jira address and a token before turning the watcher on.")
    if out["enabled"] and out["auth"] == "basic" and not out["user"]:
        raise JiraError("Sign-in with a user and token needs the user (on Jira Cloud: your email).")
    return out


_settings_lock = threading.Lock()


def save_settings(data: dict[str, Any]) -> dict[str, Any]:
    with _settings_lock:
        previous = load_settings()
        settings = clean_settings(data, previous)
        connection = ("url", "auth", "user", "token", "jql")
        write_private_json(_settings_file(), settings)
    if any(previous.get(k) != settings.get(k) for k in connection):
        # Another Jira or another query: what's there now is not "new". The next poll takes a fresh baseline.
        with _issues_lock:
            state = load_state()
            state["baseline"] = False
            _store_state(state)
    return settings


def folder_for(project: str, settings: dict[str, Any]) -> str:
    folders = settings.get("folders") or {}
    return folders.get(str(project or "").upper()) or folders.get("*") or ""


# --- the REST client ------------------------------------------------------------------------------

class JiraClient:
    """Jira's REST API v2 over urllib. Works with Data Center / Server and Cloud."""

    def __init__(self, settings: dict[str, Any], timeout: float = 20.0) -> None:
        self.base = str(settings.get("url") or "").rstrip("/")
        self.settings = settings
        self.timeout = timeout
        self._search_path = "/rest/api/2/search/jql" if ".atlassian.net" in self.base else "/rest/api/2/search"
        self._subtask_types: dict[str, str] = {}

    # plumbing
    def _headers(self) -> dict[str, str]:
        from . import __version__

        token = str(self.settings.get("token") or "")
        if self.settings.get("auth") == "basic":
            pair = f"{self.settings.get('user') or ''}:{token}".encode()
            auth = "Basic " + base64.b64encode(pair).decode()
        else:
            auth = f"Bearer {token}"
        return {"Authorization": auth, "Accept": "application/json", "Content-Type": "application/json",
                "User-Agent": f"dcode/{__version__}"}

    def _context(self) -> Any:
        if not self.base.lower().startswith("https:"):
            return None
        import ssl

        if not self.settings.get("verify", True):
            return ssl._create_unverified_context()  # the user turned checking off for an internal certificate
        if self.settings.get("ca_file"):
            return ssl.create_default_context(cafile=os.path.expanduser(str(self.settings["ca_file"])))
        try:
            import certifi

            return ssl.create_default_context(cafile=certifi.where())
        except ImportError:
            return ssl.create_default_context()

    def request(self, method: str, path: str, body: Any = None, query: dict[str, Any] | None = None) -> Any:
        if not self.base:
            raise JiraError("Jira isn't set up: give its address in the Jira settings.")
        url = self.base + path + (("?" + urllib.parse.urlencode(query)) if query else "")
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(url, data=data, method=method, headers=self._headers())
        try:
            with urllib.request.urlopen(request, timeout=self.timeout, context=self._context()) as response:
                raw = response.read()
        except urllib.error.HTTPError as exc:
            raise JiraError(_http_message(exc), exc.code) from None
        except (urllib.error.URLError, OSError, ValueError) as exc:
            reason = getattr(exc, "reason", exc)
            raise JiraError(f"Can't reach Jira at {self.base}: {reason}") from None
        if not raw:
            return {}
        try:
            return json.loads(raw.decode("utf-8", errors="replace"))
        except ValueError:
            raise JiraError("Jira answered with something that isn't JSON: check the address.") from None

    # reads
    def myself(self) -> dict[str, Any]:
        me = self.request("GET", "/rest/api/2/myself")
        return {"name": me.get("displayName") or me.get("name") or "", "account_id": me.get("accountId") or "",
                "login": me.get("name") or me.get("key") or "", "email": me.get("emailAddress") or ""}

    def search(self, jql: str, limit: int = 50) -> list[dict[str, Any]]:
        query = {"jql": jql, "maxResults": limit,
                 "fields": "summary,issuetype,status,project,created,description,parent"}
        try:
            data = self.request("GET", self._search_path, query=query)
        except JiraError as exc:
            if exc.status not in (404, 410):
                raise
            # Jira Cloud retired /search for /search/jql; Data Center only has /search. Learn which this is.
            self._search_path = ("/rest/api/2/search" if self._search_path.endswith("/jql")
                                 else "/rest/api/2/search/jql")
            data = self.request("GET", self._search_path, query=query)
        return [_issue_fields(item, self.base) for item in data.get("issues") or [] if isinstance(item, dict)]

    def issue(self, key: str) -> dict[str, Any]:
        item = self.request("GET", f"/rest/api/2/issue/{urllib.parse.quote(key)}",
                            query={"fields": "summary,issuetype,status,project,created,description,parent"})
        return _issue_fields(item, self.base)

    def comments(self, key: str) -> list[dict[str, Any]]:
        data = self.request("GET", f"/rest/api/2/issue/{urllib.parse.quote(key)}/comment", query={"maxResults": 100})
        out = []
        for item in data.get("comments") or []:
            author = item.get("author") or {}
            out.append({"id": _int_id(item.get("id")), "body": _text(item.get("body")),
                        "author": {"account_id": author.get("accountId") or "",
                                   "login": author.get("name") or author.get("key") or ""}})
        return out

    # writes
    def subtask_type(self, project: str) -> str:
        if project not in self._subtask_types:
            data = self.request("GET", f"/rest/api/2/project/{urllib.parse.quote(project)}")
            kinds = [t for t in data.get("issueTypes") or [] if isinstance(t, dict) and t.get("subtask")]
            if not kinds:
                raise JiraError(f"Project {project} has no sub-task issue type, so Dcode can't add subtasks there.")
            self._subtask_types[project] = str(kinds[0].get("id"))
        return self._subtask_types[project]

    def create_subtask(self, parent: str, project: str, summary: str, description: str) -> str:
        fields = {"project": {"key": project}, "parent": {"key": parent}, "summary": summary[:250],
                  "description": description, "issuetype": {"id": self.subtask_type(project)}}
        return str(self.request("POST", "/rest/api/2/issue", {"fields": fields}).get("key") or "")

    def comment(self, key: str, text: str) -> int:
        data = self.request("POST", f"/rest/api/2/issue/{urllib.parse.quote(key)}/comment",
                            {"body": COMMENT_PREFIX + text})
        return _int_id(data.get("id"))

    def move(self, key: str, category: str, name: str = "") -> str:
        """Move an issue along its workflow to a status of ``category`` ('indeterminate' or 'done'),
        or to the status called ``name``. Returns the new status name, or '' when no transition fits."""
        data = self.request("GET", f"/rest/api/2/issue/{urllib.parse.quote(key)}/transitions")
        chosen = None
        for item in data.get("transitions") or []:
            target = item.get("to") or {}
            if name and name.lower() in (str(item.get("name") or "").lower(), str(target.get("name") or "").lower()):
                chosen = item
                break
            if not name and chosen is None and (target.get("statusCategory") or {}).get("key") == category:
                chosen = item
        if chosen is None:
            return ""
        self.request("POST", f"/rest/api/2/issue/{urllib.parse.quote(key)}/transitions",
                     {"transition": {"id": str(chosen.get("id"))}})
        return str((chosen.get("to") or {}).get("name") or chosen.get("name") or "")


def _http_message(exc: urllib.error.HTTPError) -> str:
    try:
        payload = json.loads(exc.read().decode("utf-8", errors="replace"))
    except (ValueError, OSError):
        payload = {}
    parts = [str(m) for m in payload.get("errorMessages") or []] if isinstance(payload, dict) else []
    if isinstance(payload, dict) and isinstance(payload.get("errors"), dict):
        parts += [f"{k}: {v}" for k, v in payload["errors"].items()]
    detail = "; ".join(parts)[:300]
    if exc.code == 401:
        return "Jira didn't accept the sign-in: check the token (and the user, for Jira Cloud)." + (f" ({detail})" if detail else "")
    if exc.code == 403:
        return "Jira says this account may not do that." + (f" ({detail})" if detail else "")
    return f"Jira answered {exc.code}" + (f": {detail}" if detail else ".")


def _int_id(value: Any) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def _text(value: Any) -> str:
    """A field as plain text: API v2 gives strings, but some Cloud fields arrive as rich-text documents."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, dict):
        if value.get("type") == "text":
            return str(value.get("text") or "")
        inner = "".join(_text(part) for part in value.get("content") or [])
        return inner + ("\n" if value.get("type") in ("paragraph", "heading", "listItem", "codeBlock") else "")
    if isinstance(value, list):
        return "".join(_text(part) for part in value)
    return str(value)


def _issue_fields(item: dict[str, Any], base: str) -> dict[str, Any]:
    fields = item.get("fields") or {}
    kind = fields.get("issuetype") or {}
    status = fields.get("status") or {}
    key = str(item.get("key") or "")
    return {"key": key, "project": str((fields.get("project") or {}).get("key") or key.rsplit("-", 1)[0]),
            "type": str(kind.get("name") or ""), "is_subtask": bool(kind.get("subtask")),
            "summary": str(fields.get("summary") or ""), "status": str(status.get("name") or ""),
            "status_category": str((status.get("statusCategory") or {}).get("key") or ""),
            "created": str(fields.get("created") or ""), "description": _text(fields.get("description")).strip(),
            "parent": str((fields.get("parent") or {}).get("key") or ""), "url": f"{base}/browse/{key}"}


# --- issues Dcode knows about ---------------------------------------------------------------------

_issues_lock = threading.RLock()


def load_state() -> dict[str, Any]:
    data = _read_json(_issues_file(), {})
    data = data if isinstance(data, dict) else {}
    issues = data.get("issues") if isinstance(data.get("issues"), dict) else {}
    return {"baseline": bool(data.get("baseline")), "issues": issues, "me": data.get("me") or {},
            "last_poll": data.get("last_poll") or "", "last_error": data.get("last_error") or ""}


def _store_state(state: dict[str, Any]) -> None:
    issues = state["issues"]
    if len(issues) > KEEP_ISSUES:  # forget the oldest finished ones
        finished = sorted((v.get("seen") or "", k) for k, v in issues.items() if v.get("state") not in ACTIVE)
        for _, key in finished[:len(issues) - KEEP_ISSUES]:
            issues.pop(key, None)
    write_private_json(_issues_file(), state)


def update_issue(key: str, **changes: Any) -> dict[str, Any] | None:
    with _issues_lock:
        state = load_state()
        issue = state["issues"].get(key)
        if issue is None:
            return None
        issue.update(changes, updated=_now())
        _store_state(state)
        return dict(issue)


def get_issue(key: str) -> dict[str, Any] | None:
    issue = load_state()["issues"].get(clean_key(key))
    return dict(issue) if issue else None


def list_issues(include_dismissed: bool = False) -> list[dict[str, Any]]:
    issues = [v for v in load_state()["issues"].values() if include_dismissed or v.get("state") != "dismissed"]
    return sorted(issues, key=lambda v: (v.get("created") or v.get("seen") or ""), reverse=True)


def counts() -> dict[str, int]:
    """How many issues are waiting on you (planned) and how many Dcode is busy with."""
    out = {"waiting": 0, "active": 0, "new": 0}
    for issue in load_state()["issues"].values():
        state = issue.get("state")
        out["waiting"] += state == "planned"
        out["active"] += state in ACTIVE
        out["new"] += state == "new"
    return out


def request(key: str, what: str) -> bool:
    """Ask the hub's watcher to plan, start or stop an issue (from the terminal, which has no watcher).
    A file per request, so the terminal never rewrites the hub's state file."""
    key = clean_key(key)
    if not key or what not in ("plan", "work", "stop"):
        return False
    folder = _requests_dir()
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{key}.{what}").write_text(_now(), encoding="utf-8")
    return True


def read_log(key: str, run_id: str, max_bytes: int = 400_000) -> str:
    path = _log_dir(key) / f"{re.sub(r'[^0-9A-Za-z_-]', '', str(run_id))}.log"
    try:
        size = path.stat().st_size
        with path.open("rb") as handle:
            if size > max_bytes:
                handle.seek(size - max_bytes)
            text = handle.read().decode("utf-8", errors="replace")
    except OSError:
        return ""
    return (f"… ({size - max_bytes:,} earlier bytes not shown)\n" if size > max_bytes else "") + text


def enabled() -> bool:
    return bool(load_settings().get("enabled"))


# --- prompts and plans ---------------------------------------------------------------------------

def _issue_text(issue: dict[str, Any]) -> str:
    description = (issue.get("description") or "").strip()
    if len(description) > MAX_DESCRIPTION:
        description = description[:MAX_DESCRIPTION] + "\n… (the rest of the description is cut)"
    head = f"Jira issue {issue['key']} ({issue.get('type') or 'issue'}): {issue.get('summary') or ''}"
    return head + ("\n\n" + description if description else "\n\n(The issue has no description.)")


def plan_prompt(issue: dict[str, Any]) -> str:
    return (f"{_issue_text(issue)}\n\n"
            "Plan this work. Read the project as much as you need, but change nothing. Then answer with only the "
            "subtasks, in the order to do them, one per line, each in this form:\n"
            "- <short title> | <what to do, and how to check it is done>\n"
            f"Use 1 to {min(6, MAX_SUBTASKS)} subtasks: one is right for a small change. No other text.")


_ITEM = re.compile(r"^\s*(?:[-*•]|\d{1,2}[.)])\s+(.+?)\s*$")


def parse_plan(answer: str) -> list[dict[str, str]]:
    """The subtasks in a planning answer: list lines, 'title | detail'. Anything else is ignored."""
    out: list[dict[str, str]] = []
    for line in str(answer or "").splitlines():
        match = _ITEM.match(line)
        if not match:
            continue
        text = match.group(1).replace("**", "").replace("`", "'").strip()
        title, _, detail = text.partition("|")
        title = title.strip(" -:").strip()
        if not title:
            continue
        out.append({"summary": title[:200], "detail": " ".join(detail.split())[:1000]})
        if len(out) >= MAX_SUBTASKS:
            break
    return out


def work_prompt(issue: dict[str, Any], index: int) -> str:
    subtasks = issue.get("subtasks") or []
    lines = []
    for number, item in enumerate(subtasks, 1):
        mark = "done" if item.get("state") == "done" else "now" if number == index + 1 else "later"
        label = f"{item['key']} " if item.get("key") else ""
        lines.append(f"{number}. [{mark}] {label}{item['summary']}")
    current = subtasks[index]
    detail = f"\n{current['detail']}" if current.get("detail") else ""
    return (f"{_issue_text(issue)}\n\nThe work is split into these subtasks:\n" + "\n".join(lines) +
            f"\n\nDo subtask {index + 1} now, and only that one: {current['summary']}{detail}\n"
            "Check your change (run the project's tests or the command that proves it, if there is one). "
            "End with a short report: what you changed and how you checked it.")


# --- running Dcode --------------------------------------------------------------------------------

Runner = Callable[[str, dict[str, Any], str, str, str, Path], tuple[int, str]]


class _Process:
    """The run in progress, so Stop can end it and everything it started."""

    def __init__(self) -> None:
        self.popen: subprocess.Popen | None = None
        self.stopped = False

    def stop(self) -> None:
        self.stopped = True
        popen = self.popen
        if popen is None or popen.poll() is not None:
            return
        try:
            os.killpg(popen.pid, signal.SIGTERM)
        except (OSError, AttributeError):
            popen.terminate()
        try:
            popen.wait(5)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(popen.pid, signal.SIGKILL)
            except (OSError, AttributeError):
                popen.kill()


def dcode_runner(env: dict[str, str] | None, timeout: int, process: _Process) -> Runner:
    """Runs ``dcode run`` and returns (exit code, the final answer). Output goes to the log."""
    from .schedules import self_command

    def run(kind: str, issue: dict[str, Any], prompt: str, folder: str, mode: str, log_path: Path) -> tuple[int, str]:
        answer_path = log_path.with_suffix(".answer")
        argv = self_command() + ["run", "--mode", mode, "--answer-file", str(answer_path), prompt]
        child_env = dict(env if env is not None else os.environ)
        child_env.update(DCODE_JIRA_ISSUE=issue["key"], DCODE_CRON_JOB=f"jira {issue['key']} {kind}", DCODE_NO_UI="1")
        with log_path.open("ab") as log:
            log.write(f"# {issue['key']} · {kind} · dcode run --mode {mode} (in {folder})\n\n".encode())
            log.flush()
            try:
                popen = subprocess.Popen(argv, cwd=folder, env=child_env, stdin=subprocess.DEVNULL, stdout=log,
                                         stderr=subprocess.STDOUT, start_new_session=True)
            except OSError as exc:
                log.write(f"Could not start Dcode: {exc}\n".encode())
                return 127, ""
            process.popen = popen
            try:
                code = popen.wait(timeout)
            except subprocess.TimeoutExpired:
                process.stop()
                log.write(f"\n# stopped after the {timeout}s time limit\n".encode())
                code = 124
            finally:
                process.popen = None
        try:
            answer = answer_path.read_text(encoding="utf-8")
            answer_path.unlink(missing_ok=True)
        except OSError:
            answer = ""
        return code, answer

    return run


# --- the watcher (lives in the hub) -----------------------------------------------------------------

class JiraWatcher:
    """Polls Jira, plans new issues and does the work you started. One job at a time, in order."""

    def __init__(self, env: dict[str, str] | None = None, runner: Runner | None = None,
                 client: Callable[[dict[str, Any]], JiraClient] | None = None) -> None:
        self.env = env
        self._runner = runner
        self._client_factory = client or JiraClient
        self._queue: list[tuple[str, str]] = []          # (issue key, "plan" | "work")
        self._lock = threading.Lock()
        self._wake = threading.Event()
        self._stop = threading.Event()
        self._current: tuple[str, str] | None = None
        self._process = _Process()
        self._next_poll = 0.0

    # lifecycle
    def start(self) -> JiraWatcher:
        self._settle()
        threading.Thread(target=self._loop, name="dcode-jira", daemon=True).start()
        threading.Thread(target=self._work_loop, name="dcode-jira-work", daemon=True).start()
        return self

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        self._process.stop()

    def busy(self) -> bool:
        with self._lock:
            return bool(self._current or self._queue)

    def status(self) -> dict[str, Any]:
        state = load_state()
        with self._lock:
            current = {"key": self._current[0], "kind": self._current[1]} if self._current else None
            queued = [{"key": k, "kind": w} for k, w in self._queue]
        return {"me": state["me"], "last_poll": state["last_poll"], "last_error": state["last_error"],
                "current": current, "queued": queued, "baseline": state["baseline"]}

    def _settle(self) -> None:
        """Work left half done by a hub that went away is 'stopped', not 'working' forever."""
        with _issues_lock:
            state = load_state()
            for issue in state["issues"].values():
                if issue.get("state") in ACTIVE:
                    issue["state"] = "stopped" if issue["state"] != "planning" else "new"
                    for item in issue.get("subtasks") or []:
                        if item.get("state") == "working":
                            item["state"] = "todo"
                for run in issue.get("runs") or []:
                    if run.get("status") == "running":
                        run.update(status="stopped", finished=run.get("finished") or _now())
            _store_state(state)

    def _loop(self) -> None:
        while not self._stop.wait(TICK):
            try:
                self.tick()
            except Exception:
                pass  # a broken file or an unreachable Jira must not stop the watcher

    def tick(self, now: float | None = None) -> None:
        self._take_requests()
        settings = load_settings()
        now = time.monotonic() if now is None else now
        if settings.get("enabled") and now >= self._next_poll:
            self._next_poll = now + int(settings.get("interval") or DEFAULT_INTERVAL)
            self.poll(settings)

    def _take_requests(self) -> None:
        folder = _requests_dir()
        if not folder.is_dir():
            return
        for path in sorted(folder.iterdir()):
            key, _, what = path.name.partition(".")
            path.unlink(missing_ok=True)
            try:
                if what == "stop":
                    self.stop_issue(key)
                elif what in ("plan", "work"):
                    self.ask(key, what)
            except JiraError:
                pass

    # polling
    def poll(self, settings: dict[str, Any] | None = None) -> list[str]:
        """Read Jira once. Returns the keys that are new (for tests)."""
        settings = settings or load_settings()
        client = self._client_factory(settings)
        try:
            me = client.myself()
            found = client.search(settings["jql"])
        except JiraError as exc:
            with _issues_lock:
                state = load_state()
                state.update(last_error=str(exc), last_poll=_now())
                _store_state(state)
            return []
        wanted = {t.lower() for t in settings.get("types") or []}
        fresh: list[str] = []
        with _issues_lock:
            state = load_state()
            baseline = state["baseline"]
            for item in found:
                if item["is_subtask"] or (wanted and item["type"].lower() not in wanted):
                    continue
                known = state["issues"].get(item["key"])
                if known is not None:
                    known.update(status=item["status"], status_category=item["status_category"],
                                 summary=item["summary"], description=item["description"], type=item["type"])
                    continue
                state["issues"][item["key"]] = {**item, "state": "new" if baseline else "existing", "seen": _now(),
                                                "updated": _now(), "subtasks": [], "runs": [], "note": "",
                                                "seen_comment": 0}
                if baseline:
                    fresh.append(item["key"])
            state.update(baseline=True, me=me, last_poll=_now(), last_error="")
            _store_state(state)
        for key in fresh:
            self._enqueue(key, "plan")
        self._check_go_comments(client, settings, me)
        return fresh

    def _check_go_comments(self, client: JiraClient, settings: dict[str, Any], me: dict[str, Any]) -> None:
        word = str(settings.get("go_word") or "").strip().lower()
        if not word:
            return
        waiting = [i for i in list_issues() if i.get("state") == "planned"][:10]
        for issue in waiting:
            try:
                comments = client.comments(issue["key"])
            except JiraError:
                continue
            for comment in comments:
                if comment["id"] <= int(issue.get("seen_comment") or 0):
                    continue
                author = comment["author"]
                mine = (me.get("account_id") and author["account_id"] == me["account_id"]) or \
                       (me.get("login") and author["login"] == me["login"])
                if mine and not comment["body"].startswith(COMMENT_PREFIX) and word in comment["body"].lower():
                    update_issue(issue["key"], seen_comment=comment["id"])
                    try:
                        self.ask(issue["key"], "work", by="your comment in Jira")
                    except JiraError as exc:
                        update_issue(issue["key"], note=f"Your go in Jira couldn't start the work: {exc}")
                    break

    # asking for work
    def ask(self, key: str, what: str, by: str = "you") -> dict[str, Any]:
        """Plan an issue (again) or start its work. Raises JiraError with the reason it can't."""
        key = clean_key(key)
        issue = get_issue(key)
        if issue is None:
            if not key:
                raise JiraError("That isn't an issue key (like OPS-12).")
            issue = self._fetch(key)
        with self._lock:
            if (key, what) in self._queue or self._current == (key, what):
                return issue
        if issue.get("state") in ACTIVE:
            raise JiraError(f"{key} is already {issue['state']}.")
        if what == "work":
            if not issue.get("subtasks"):
                raise JiraError(f"{key} has no plan yet: plan it first.")
            if not folder_for(issue.get("project", ""), load_settings()):
                raise JiraError(f"Dcode doesn't know where project {issue.get('project')}'s code is: "
                                "add its folder in the Jira settings.")
            issue = update_issue(key, state="queued", note=f"Started by {by}.") or issue
        else:
            issue = update_issue(key, state="new", note="") or issue
        self._enqueue(key, what)
        return issue

    def _fetch(self, key: str) -> dict[str, Any]:
        """An issue Dcode hasn't seen (asked for by key): read it from Jira and keep it."""
        item = self._client_factory(load_settings()).issue(key)
        with _issues_lock:
            state = load_state()
            state["issues"][key] = {**item, "state": "existing", "seen": _now(), "updated": _now(), "subtasks": [],
                                    "runs": [], "note": "", "seen_comment": 0}
            _store_state(state)
            return dict(state["issues"][key])

    def _enqueue(self, key: str, what: str) -> None:
        with self._lock:
            if (key, what) not in self._queue:
                self._queue.append((key, what))
        self._wake.set()

    def stop_issue(self, key: str) -> bool:
        key = clean_key(key)
        stopped = False
        with self._lock:
            before = len(self._queue)
            self._queue = [entry for entry in self._queue if entry[0] != key]
            stopped = len(self._queue) != before
            running = self._current is not None and self._current[0] == key
        if running:
            self._process.stop()
            stopped = True
        issue = get_issue(key)
        if stopped and issue and issue.get("state") in ACTIVE:
            update_issue(key, state="stopped" if issue["state"] != "planning" else "plan_failed", note="Stopped by you.")
        return stopped

    def dismiss(self, key: str) -> bool:
        self.stop_issue(key)
        return update_issue(clean_key(key), state="dismissed") is not None

    # the worker
    def _work_loop(self) -> None:
        while not self._stop.is_set():
            self._wake.wait(5)
            self._wake.clear()
            while not self._stop.is_set() and self.run_next():
                pass

    def run_next(self) -> tuple[str, str] | None:
        """Do the next queued job to the end (blocking). Returns it, or None when the queue is empty."""
        with self._lock:
            if not self._queue:
                return None
            self._current = self._queue.pop(0)
            job = self._current
        try:
            self.run_job(*job)
        except Exception as exc:  # never let one issue stop the rest
            update_issue(job[0], state="failed", note=f"Dcode hit an error: {exc}")
        finally:
            with self._lock:
                self._current = None
        return job

    def _run(self, kind: str, issue: dict[str, Any], prompt: str, folder: str, mode: str,
             subtask: int | None = None) -> tuple[int, str, dict[str, Any]]:
        folder_path = _log_dir(issue["key"])
        folder_path.mkdir(parents=True, exist_ok=True)
        run_id = datetime.now().strftime("%Y%m%d-%H%M%S")
        while (folder_path / f"{run_id}.log").exists():
            run_id += "x"
        log_path = folder_path / f"{run_id}.log"
        log_path.touch(mode=0o600)
        record = {"id": run_id, "kind": kind, "subtask": subtask, "status": "running", "started": _now(), "finished": None}
        issue = update_issue(issue["key"], runs=[*(get_issue(issue["key"]) or {}).get("runs", [])[-29:], record]) or issue
        self._process = _Process()
        settings = load_settings()
        runner = self._runner or dcode_runner(self.env, int(settings.get("timeout") or DEFAULT_TIMEOUT), self._process)
        started = time.monotonic()
        code, answer = runner(kind, issue, prompt, folder, mode, log_path)
        if self._process.stopped:
            code = -1
        record.update(status="ok" if code == 0 else "stopped" if code == -1 else "failed", exit_code=code,
                      finished=_now(), duration=round(time.monotonic() - started, 1))
        latest = get_issue(issue["key"]) or issue
        runs = [record if r.get("id") == run_id else r for r in latest.get("runs") or []]
        update_issue(issue["key"], runs=runs)
        return code, answer, record

    def run_job(self, key: str, what: str) -> None:
        issue = get_issue(key)
        if issue is None or issue.get("state") == "dismissed":
            return
        if what == "plan":
            self.plan(issue)
        else:
            self.work(issue)

    def plan(self, issue: dict[str, Any]) -> None:
        settings = load_settings()
        key = issue["key"]
        folder = folder_for(issue.get("project", ""), settings)
        if not folder:  # no code to read: plan from the issue's text alone, in an empty folder
            scratch = jira_dir() / "work" / key
            scratch.mkdir(parents=True, exist_ok=True)
            folder = str(scratch)
        update_issue(key, state="planning", note="")
        code, answer, _ = self._run("plan", issue, plan_prompt(issue), folder, "plan")
        if code == -1:
            update_issue(key, state="plan_failed", note="Stopped by you.")
            return
        subtasks = parse_plan(answer)
        if not subtasks:
            update_issue(key, state="plan_failed",
                         note="The plan had no subtasks Dcode could read." if code == 0 else "Planning failed: see its log.")
            return
        items = [{**s, "key": "", "state": "todo"} for s in subtasks]
        note = ""
        client = self._client_factory(settings)
        if settings.get("subtasks", True):
            try:
                for item in items:
                    item["key"] = client.create_subtask(key, issue["project"], item["summary"],
                                                        item["detail"] + f"\n\n(Planned by Dcode for {key}.)")
            except JiraError as exc:
                note = f"Couldn't add subtasks in Jira ({exc}); they are kept in Dcode."
        seen = 0
        try:
            lines = "\n".join(f"# {(i['key'] + ' ') if i['key'] else ''}{i['summary']}" for i in items)
            word = str(settings.get("go_word") or "").strip()
            how = f" Comment \"{word}\" here to start." if word else ""
            seen = client.comment(key, f"I planned this in {len(items)} step(s):\n{lines}\n{how}".rstrip())
        except JiraError:
            pass
        latest = get_issue(key) or issue
        update_issue(key, state="planned", subtasks=items, note=note,
                     seen_comment=max(seen, int(latest.get("seen_comment") or 0)))

    def work(self, issue: dict[str, Any]) -> None:
        settings = load_settings()
        key = issue["key"]
        folder = folder_for(issue.get("project", ""), settings)
        mode = settings.get("mode") if settings.get("mode") in WORK_MODES else "auto"
        client = self._client_factory(settings)
        update_issue(key, state="working", note="")
        subtasks = [dict(s) for s in issue.get("subtasks") or []]
        for index, item in enumerate(subtasks):
            if item.get("state") == "done":
                continue
            item["state"] = "working"
            update_issue(key, subtasks=subtasks)
            if item.get("key"):
                _quiet(client.move, item["key"], "indeterminate")
            current = {**(get_issue(key) or issue), "subtasks": subtasks}
            code, answer, record = self._run("work", current, work_prompt(current, index), folder, mode, index)
            report = answer.strip()[:MAX_REPORT] or "(no report)"
            if code == 0:
                item["state"] = "done"
                update_issue(key, subtasks=subtasks)
                if item.get("key"):
                    _quiet(client.move, item["key"], "done", str(settings.get("done_status") or ""))
                    _quiet(client.comment, item["key"], f"Done.\n\n{report}")
                continue
            item["state"] = "failed" if code != -1 else "todo"
            stopped = code == -1
            why = ("stopped by you" if stopped else
                   "it needed approval for something its work mode doesn't allow" if code == 3 else
                   "it ran out of time" if code == 124 else f"it ended with exit code {code}")
            update_issue(key, subtasks=subtasks, state="stopped" if stopped else "failed",
                         note=f"Subtask {index + 1} didn't finish: {why}.")
            if not stopped:
                _quiet(client.comment, key, f"Subtask {index + 1} ({item['summary']}) didn't finish: {why}. "
                                            f"Log: run {record['id']} on this machine.\n\n{report}")
            return
        update_issue(key, subtasks=subtasks, state="done", note="All subtasks are done.")
        _quiet(client.comment, key, f"All {len(subtasks)} subtask(s) are done." +
               ("" if settings.get("close_parent") else " Ready for your review."))
        if settings.get("close_parent"):
            _quiet(client.move, key, "done", str(settings.get("done_status") or ""))


def _quiet(call: Callable[..., Any], *args: Any) -> Any:
    """A Jira update that must not stop the work (a workflow without that transition, a lost connection)."""
    try:
        return call(*args)
    except JiraError:
        return None


def test_connection(data: dict[str, Any]) -> dict[str, Any]:
    """Try the settings being edited (with the saved token unless a new one is given)."""
    settings = {**load_settings(), **{k: v for k, v in data.items() if k in DEFAULTS and k != "token"}}
    if data.get("token") and "•" not in str(data["token"]):
        settings["token"] = str(data["token"]).strip()
    client = JiraClient(settings, timeout=10)
    try:
        me = client.myself()
        found = client.search(settings.get("jql") or DEFAULT_JQL, limit=20)
    except JiraError as exc:
        return {"ok": False, "error": str(exc)}
    return {"ok": True, "me": me, "matches": len(found)}
