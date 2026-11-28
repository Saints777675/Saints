import re
import unicodedata

TIERS = ("eco", "balanced", "quality")

def classify(prompt, rules):
    text = unicodedata.normalize("NFKD", prompt.casefold()).encode("ascii", "ignore").decode()
    def matches(group):
        return sum(word in text for word in rules[group])
    files = len(set(re.findall(r"[\w/-]+\.(?:tsx?|jsx?|py|sql|css|md)\b", text)))
    if matches("critical") or files >= 8 or "falhou repetidamente" in text:
        return "quality"
    if files >= 3 or matches("medium") or len(text) > 900:
        return "balanced"
    return "eco" if matches("simple") or len(text.split()) < 8 else "balanced"

def select(tier, models, catalog, manual=None, effort=None):
    spec = models[tier]
    for model in ([manual] if manual else spec["models"]):
        if model not in catalog:
            continue
        levels = catalog[model]
        for level in ([effort] if effort else [spec["effort"], "medium", "low", "high"]):
            if level in levels:
                return model, level
    raise ValueError("Modelo ou raciocínio indisponível. Consulte --status e --config.")
