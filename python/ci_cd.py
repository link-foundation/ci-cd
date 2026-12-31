"""CI policy and shared repository engine client."""
import os
import re
import subprocess
import sys

if __package__:
    from .policy import pipeline_status, change_scope, version_bump, release_decision
else:
    from policy import pipeline_status, change_scope, version_bump, release_decision

POLICIES = {
    "pipelineStatus": pipeline_status, "changeScope": change_scope,
    "versionBump": version_bump, "releaseDecision": release_decision,
}


def run_task(root, name, args=()):
    """Run a packaged Python pipeline task with literal arguments."""
    return run(["task", f"--root={root}", "--", "python", name, *args])


def run(args):
    if args[:1] == ["policy"]:
        if len(args) != 5 or args[1] not in POLICIES or not all(
            re.fullmatch(r"0|[1-9][0-9]{0,9}", n) and int(n) <= 2147483647
            for n in args[2:]
        ):
            raise ValueError("Invalid policy arguments")
        print(POLICIES[args[1]](*map(int, args[2:])))
        return 0
    engine = os.environ.get("CI_CD_ENGINE")
    return subprocess.call((["node", engine] if engine else ["ci-cd"]) + args)


if __name__ == "__main__":
    try:
        sys.exit(run(sys.argv[1:]))
    except (ValueError, OSError) as exc:
        print(exc, file=sys.stderr)
        sys.exit(2)
