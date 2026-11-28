import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from classifier import TIERS, classify, select
from context_manager import instructions
from executor import catalog, cli, execute, run
from skill_selector import relevant
from token_tracker import connect, record, totals
from validator import checks, validate

ROOT = Path(__file__).resolve().parents[1]

def main(argv=None):
    parser = argparse.ArgumentParser(prog="smart-codex", description="Roteamento local de tarefas para o Codex CLI.")
    mode = parser.add_mutually_exclusive_group()
    for tier in TIERS:
        mode.add_argument("--"+tier, dest="tier", action="store_const", const=tier)
    for flag in ("status","config","stats","dry-run","read-only"):
        parser.add_argument("--"+flag, action="store_true")
    parser.add_argument("--model")
    parser.add_argument("--effort",choices=["low","medium","high","xhigh"])
    parser.add_argument("prompt",nargs="?")
    args = parser.parse_args(argv)
    def load(name):
        return json.loads((ROOT/"config"/(name+".json")).read_text(encoding="utf-8-sig"))
    models, budget = load("models"), load("budget")
    data = Path(os.getenv("LOCALAPPDATA",str(Path.home())))/"CodexSmartRouterData"/"usage.sqlite"
    if args.config:
        print(ROOT/"config", json.dumps(models,indent=2), budget, sep="\n")
        return 0
    if args.stats:
        print("Modelo, esforço, tentativas, tentativas com métricas, tokens de entrada, em cache e de saída. Franquia Plus não informada.")
        for row in totals(connect(data)):
            print(*row)
        return 0
    exe = cli()
    available = catalog(exe)
    auth = run([exe,"login","status"])
    authenticated = auth.returncode == 0 and "chatgpt" in (auth.stdout+auth.stderr).lower()
    if args.status:
        print(run([exe,"--version"]).stdout.strip(), "ChatGPT:", authenticated)
        for model,levels in available.items(): print(model, ",".join(levels))
        return 0 if authenticated else 2
    if not args.prompt: parser.error("Informe a tarefa.")
    root = Path.cwd()
    tier = args.tier or classify(args.prompt, load("routing-rules"))
    skills = relevant(args.prompt, root)
    gates = [] if args.read_only else checks(root)
    last = ""
    attempts = min(3,max(1,int(budget["max_attempts"])))
    seconds = min(3600,max(15,int(budget["timeout_seconds"])))
    db = None if args.dry_run else connect(data)
    for attempt in range(attempts):
        model, effort = select(tier, models, available, args.model, args.effort)
        if attempt == 0 and db:
            previous = db.execute("SELECT model,effort FROM runs ORDER BY rowid DESC LIMIT 1").fetchone()
            if previous: last = "/".join(previous)
        current = model+"/"+effort
        print(("Troca automática: "+last+" -> "+current if last and last != current and not args.model and (attempt or not args.tier) else "Seleção: "+current), flush=True)
        if args.dry_run:
            print("Skills:", ", ".join(skills) or "—", "| Verificações:", ", ".join(n for n,_ in gates) or "revisão")
            return 0
        if not authenticated: raise ValueError("Entre pelo ChatGPT no Codex CLI.")
        ok, answer, usage = execute(exe,model,effort,instructions(args.prompt,skills,failed if attempt else ""),args.read_only,seconds)
        if ok and answer: print(answer)
        outcome, failed = validate(exe,gates,seconds) if ok else ("execução interrompida","")
        record(db,model,effort,outcome,usage)
        print(outcome, failed, flush=True)
        if outcome == "validado" or (args.read_only and ok): return 0
        if outcome != "falha de validação" or args.model or tier == "quality": return 2
        last = current
        tier = TIERS[TIERS.index(tier)+1]
    return 2

if __name__ == "__main__":
    if not sys.stdout.isatty(): sys.stdout.reconfigure(encoding="utf-8")
    try:
        raise SystemExit(main())
    except (ValueError, OSError, KeyError, subprocess.TimeoutExpired) as error:
        print("Interrompido:", type(error).__name__, str(error) if isinstance(error,ValueError) else "Verifique o ambiente e tente novamente.", file=sys.stderr)
        raise SystemExit(2)
