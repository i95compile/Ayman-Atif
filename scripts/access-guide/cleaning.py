import re
import unicodedata
from collections import defaultdict
from datetime import date


def name_key(name):
    """A key for comparing names. Keep the original name for display."""
    text = unicodedata.normalize("NFKD", name or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    return " ".join(text.casefold().split())


def clean_phone(raw, country_code="212"):
    """'+' and digits with a country code, or None when a person should check it."""
    raw = (raw or "").strip()
    digits = re.sub(r"\D", "", raw)
    if raw.startswith("+"):
        pass
    elif digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = country_code + digits[1:]
    else:
        return None  # no prefix at all: don't guess the country
    return "+" + digits if 8 <= len(digits) <= 15 else None


def parse_date(raw):
    """Return (date, None) or (None, reason). Never guesses between day and month."""
    raw = (raw or "").strip()
    if not raw:
        return None, "empty"
    try:
        return date.fromisoformat(raw[:10]), None
    except ValueError:
        pass
    m = re.fullmatch(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?", raw)
    if not m:
        return None, f"unknown format: {raw!r}"
    a, b, year = map(int, m.groups())
    if a <= 12 and b <= 12 and a != b:
        return None, f"day and month could be swapped: {raw!r}"
    day, month = (b, a) if b > 12 else (a, b)
    try:
        return date(year, month, day), None
    except ValueError:
        return None, f"not a real date: {raw!r}"


def duplicate_candidates(contacts):
    """Groups of contact IDs sharing name + email, or name + phone when email is blank.
    These are candidates for a person to review. Nothing is merged."""
    groups = defaultdict(list)
    for c in contacts:
        name = name_key(c["FullName"])
        email = (c["Email"] or "").strip().casefold()
        if email:
            groups[("email", name, email)].append(c["ContactID"])
        elif phone := clean_phone(c["Phone"]):
            groups[("phone", name, phone)].append(c["ContactID"])
    return [ids for ids in groups.values() if len(ids) > 1]
