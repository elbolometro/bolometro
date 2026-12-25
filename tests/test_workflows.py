"""The recheck workflow is weekly and proposes the data changes as a PR on its own branch (BOLO-62, BOLO-102)."""
import os
import re
import subprocess
from pathlib import Path

import pytest

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "recomprobar-entradas.yml"


def text():
    return WORKFLOW.read_text(encoding="utf-8")


def code():
    return "\n".join(l for l in text().splitlines() if not l.strip().startswith("#"))


def test_scheduled_and_manual():
    t = text()
    assert "schedule:" in t and "cron:" in t and "workflow_dispatch:" in t


def test_exact_permissions():
    c = code()
    block = re.search(r"^permissions:\n((?:  .+\n)+)", c, re.M).group(1)
    perms = dict(line.strip().split(": ") for line in block.splitlines())
    assert perms == {"contents": "write", "pull-requests": "write", "issues": "write"}


def test_runs_monitor_online_with_write_and_report():
    assert "python3 -m src.ticket_monitor --online --write --report" in code()


def test_opens_a_pr_from_its_own_branch_and_never_pushes_to_main():
    c = code()
    assert "bot/recomprobar-entradas" in c
    assert "git checkout -B bot/recomprobar-entradas" in c
    assert "git push --force-with-lease" in c and "gh pr create" in c and "gh pr edit" in c
    assert "git diff --quiet" in c
    # every push goes to the bot branch, never to main
    for line in (l for l in c.splitlines() if "git push" in l):
        assert "bot/recomprobar-entradas" in line and "main" not in line.replace("bot/recomprobar-entradas", "")
    assert "gh pr merge" not in c and "--auto" not in c
    assert "--base main" in c


def test_keeps_report_artifact_and_issue():
    c = code()
    assert "upload-artifact" in c and "gh issue" in c


def test_actions_pinned_by_sha():
    for line in (l for l in text().splitlines() if "uses:" in l):
        assert re.search(r"@[0-9a-f]{40} # v", line)


def test_checkout_does_not_persist_credentials():
    assert "persist-credentials: false" in code()
    assert "persist-credentials: true" not in code()


def test_has_concurrency_and_timeout():
    c = code()
    assert re.search(r"^concurrency:\n  group: ", c, re.M) and "timeout-minutes:" in c


def test_runs_pytest_before_pushing():
    c = code()
    assert "pytest" in c and c.index("pytest") < c.index("git push")


def test_looks_up_the_pr_with_pr_list_not_pr_view():
    c = code()
    assert "gh pr list --head bot/recomprobar-entradas" in c and "--state open" in c
    assert "gh pr view" not in c


def test_token_only_in_the_push_step():
    steps = re.split(r"^      - ", code(), flags=re.M)
    with_token = [s for s in steps if "x-access-token" in s]
    assert len(with_token) == 1 and "git push" in with_token[0]


def test_run_blocks_are_valid_bash():
    """Extracts every `run:` (inline or block) and checks it with `bash -n`."""
    lines = text().splitlines()
    scripts = []
    for n, line in enumerate(lines):
        m = re.match(r"^(\s*)(?:- )?run:\s*(.*)$", line)
        if not m:
            continue
        indent, rest = len(m.group(1)), m.group(2)
        if rest in ("|", ">", "|-"):
            block = []
            for nxt in lines[n + 1:]:
                if nxt.strip() and len(nxt) - len(nxt.lstrip()) <= indent + 1:
                    break
                block.append(nxt)
            scripts.append("\n".join(block))
        else:
            scripts.append(rest)
    assert len(scripts) >= 4
    for script in scripts:
        result = subprocess.run(["bash", "-n"], input=script, text=True, capture_output=True)
        assert result.returncode == 0, f"{result.stderr}\n---\n{script}"


def test_pr_body_keeps_the_issue_title_in_quotes():
    # bash -n accepts a badly nested quote ("...."x"...") but it silently drops the quotes: check the real value
    import shlex
    line = next(l.strip() for l in code().splitlines() if l.strip().startswith("body="))
    assert '"Informe de entradas"' in shlex.split(line)[0]


def test_daily_hot_run_has_its_own_cron_and_the_weekly_one_stays_full():
    c = code()
    crons = re.findall(r'cron: "([^"]+)"', c)
    assert len(crons) == 2 and len(set(crons)) == 2
    assert crons[0].endswith("* * 1")  # Monday, full
    assert "--online --only-hot --write --report" in c
    assert "python3 -m src.ticket_monitor --online --write --report" in c
    assert f"github.event.schedule == '{crons[1]}'" in c


RUMORS_WORKFLOW = WORKFLOW.parent / "rumores-del-dia.yml"


def rumors_code():
    return "\n".join(l for l in RUMORS_WORKFLOW.read_text(encoding="utf-8").splitlines() if not l.strip().startswith("#"))


def test_rumors_workflow_is_daily_and_proposes_by_pr_only():
    c = rumors_code()
    assert "cron:" in c and "workflow_dispatch:" in c
    assert "python3 -m src.rumor_collector" in c
    assert "gh pr create" in c and "gh pr edit" in c and "bot/rumores-del-dia" in c
    for line in (l for l in c.splitlines() if "git push" in l):
        assert "bot/rumores-del-dia" in line and "main" not in line
    assert "gh pr merge" not in c


def test_rumors_workflow_gives_the_claude_token_only_to_the_collector():
    c = rumors_code()
    assert c.count("CLAUDE_CODE_OAUTH_TOKEN") == 2  # env name + secret reference, in one step
    assert c.index("CLAUDE_CODE_OAUTH_TOKEN") < c.index("rumor_collector") < c.index("pytest")


def pr_step_script(name):
    """The bash of the step that pushes the bot branch and opens or updates its PR."""
    steps = re.split(r"^      - ", (WORKFLOW.parent / f"{name}.yml").read_text(encoding="utf-8"), flags=re.M)
    step = next(s for s in steps if "git push" in s)
    return re.sub(r"^ {10}", "", step.split("run: |\n", 1)[1], flags=re.M)


@pytest.mark.parametrize("name", ["rumores-del-dia", "recomprobar-entradas"])
def test_pr_step_can_push_when_the_bot_branch_already_exists(name, tmp_path):
    """Runs the real step twice from fresh clones against a local remote: the second push replaces the first."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (bin_dir / "gh").write_text("#!/bin/sh\nexit 0\n")
    (bin_dir / "gh").chmod(0o755)
    remote = tmp_path / "remote.git"
    env = {**os.environ, "PATH": f"{bin_dir}{os.pathsep}{os.environ['PATH']}", "GH_TOKEN": "t", "REPO": "o/r",
           "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_COUNT": "1",
           "GIT_CONFIG_KEY_0": f"url.{remote}.insteadOf", "GIT_CONFIG_VALUE_0": "https://x-access-token:t@github.com/o/r.git",
           **{f"GIT_{who}_{k}": v for who in ("AUTHOR", "COMMITTER") for k, v in (("NAME", "t"), ("EMAIL", "t@example.com"))}}

    def sh(*cmd, cwd=tmp_path):
        r = subprocess.run(cmd, cwd=cwd, env=env, text=True, capture_output=True)
        assert r.returncode == 0, r.stderr
        return r.stdout

    seed = tmp_path / "seed"
    (seed / "data").mkdir(parents=True)
    (seed / "data" / "x.json").write_text("0")
    sh("git", "init", "-q", "-b", "main", cwd=seed)
    sh("git", "add", ".", cwd=seed)
    sh("git", "commit", "-qm", "seed", cwd=seed)
    sh("git", "clone", "-q", "--bare", str(seed), str(remote))
    for day in ("1", "2"):
        work = tmp_path / f"run{day}"
        sh("git", "clone", "-q", str(remote), str(work))
        (work / "data" / "x.json").write_text(day)
        sh("bash", "-e", "-c", pr_step_script(name), cwd=work)
        assert sh("git", "show", f"bot/{name}:data/x.json", cwd=remote) == day


def test_claude_review_accepts_only_the_bot_of_our_own_workflows():
    c = (WORKFLOW.parent / "revision-claude.yml").read_text(encoding="utf-8")
    assert re.findall(r"^\s+allowed_bots:\s*(.+)$", c, re.M) == ["github-actions"]
    assert "pull_request_target:" not in c
    assert c.count("head.repo.full_name == github.repository") >= 3  # never on forks
