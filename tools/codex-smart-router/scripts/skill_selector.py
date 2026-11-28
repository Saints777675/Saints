import re
from pathlib import Path

def relevant(prompt, project):
    roots = [Path.home()/".agents/skills", Path.home()/".codex/skills", project/".agents/skills"]
    words = set(re.findall(r"[a-z]{3,}", prompt.lower()))
    found = set()
    for root in roots:
        for file in root.glob("*/SKILL.md"):
            name = file.parent.name
            if name != "codex-smart-router" and words.intersection(name.split("-")) and re.fullmatch(r"[a-z0-9-]+", name):
                found.add(name)
    return sorted(found)[:4]
