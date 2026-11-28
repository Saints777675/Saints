import json
import sys
from pathlib import Path
from executor import run, blocked

def checks(root):
    manifest = root/"package.json"
    if manifest.is_file():
        scripts = json.loads(manifest.read_text(encoding="utf-8-sig")).get("scripts",{})
        manager = "pnpm" if (root/"pnpm-lock.yaml").is_file() else "yarn" if (root/"yarn.lock").is_file() else "npm"
        return [(name,[manager,"run",name]) for name in ("lint","typecheck","test:unit","test:integration","build","test","test:a11y","test:security","test:performance") if name in scripts]
    if (root/"tests").is_dir() and list((root/"tests").glob("test*.py")):
        return [("unittest",[sys.executable,"-m","unittest","discover","-s","tests"])]
    return []

def validate(exe, gates, seconds):
    for name, args in gates:
        result = run([exe,"sandbox","-c",'sandbox_mode="workspace-write"', "--", *args],timeout=seconds)
        if result.returncode:
            output = result.stdout + result.stderr
            if blocked(output):
                return "infraestrutura", name
            signatures = ("assertionerror", "tests failed", "failed (", " failed", "error ts", "lint error", "failed to compile", "expect(received)", " problems (")
            if any(marker in output.lower() for marker in signatures):
                return "falha de validação", name
            return "falha sem diagnóstico", name
    return ("validado" if gates else "revisão manual"), ""
