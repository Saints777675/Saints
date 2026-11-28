import sqlite3

def connect(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.execute("CREATE TABLE IF NOT EXISTS runs (model TEXT, effort TEXT, outcome TEXT, input INTEGER, cached INTEGER, output INTEGER)")
    return db

def record(db, model, effort, outcome, usage):
    counts = [usage.get(key) for key in ("input_tokens","cached_input_tokens","output_tokens")]
    with db:
        db.execute("INSERT INTO runs VALUES (?,?,?,?,?,?)", (model, effort, outcome, *counts))

def totals(db):
    return db.execute("SELECT model,effort,count(*),count(input),sum(input),sum(cached),sum(output) FROM runs GROUP BY model,effort").fetchall()
