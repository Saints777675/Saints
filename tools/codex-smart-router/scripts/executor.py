import json
import os
import subprocess
from pathlib import Path

def cli():
    # Neither PATH lookup nor executable discovery should search the project.
    dirs = [p for p in os.get_exec_path() if os.path.isabs(p) and Path(p).resolve() != Path.cwd().resolve()]
    for directory in dirs:
        exe = Path(directory)/("codex.exe" if os.name == "nt" else "codex")
        if exe.is_file():
            return str(exe)
    if os.name == "nt":
        ps = Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
        result = run([str(ps), "-NoProfile", "-Command", "(Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation"], timeout=15)
        location = result.stdout.strip()
        bundled = Path(location)/"app/resources/codex.exe"
        if location and bundled.is_absolute() and bundled.is_file():
            return str(bundled)
    raise ValueError("Codex CLI não localizado.")

def run(args, *, text=None, timeout=30):
    env = dict(os.environ)
    for key in ("OPENAI_API_KEY", "CODEX_API_KEY"):
        env.pop(key, None)
    return subprocess.run(args, input=text, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, env=env, shell=False)

def catalog(exe):
    result = run([exe, "debug", "models"])
    if result.returncode:
        raise ValueError("Falha ao obter catálogo do CLI. Verifique conexão e versão.")
    return {m["slug"]: [e["effort"] for e in m.get("supported_reasoning_levels", [])]
            for m in json.loads(result.stdout)["models"] if m.get("visibility") == "list"}

def blocked(text):
    terms = ("sandbox", "provisioning", "auth", "permission", "limit", "quota", "429", "timeout","network","unavailable","connection","not found","not recognized","econn","401","403","enospc","enoent","not installed","usage cap")
    return any(word in text.lower() for word in terms)

def execute(exe, model, effort, prompt, readonly, seconds):
    args = [exe, "exec", "--ephemeral", "--json", "--skip-git-repo-check",
            "--sandbox", "read-only" if readonly else "workspace-write", "-m", model, "-c", 'model_provider="openai"',
            "-c", 'model_reasoning_effort="' + effort + '"', "-"]
    result = run(args, text=prompt, timeout=seconds)
    usage, answer, done, failed = {}, "", False, False
    for line in result.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if event.get("type") == "turn.completed":
            usage = event.get("usage") or {}
            done = True
        if event.get("type") == "turn.failed":
            failed = True
        item = event.get("item") or {}
        if item.get("type") == "agent_message":
            answer = item.get("text","")
    return (result.returncode == 0 and done and not failed), answer, usage
