import csv

from cleaning import clean_phone


def legacy_rows(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)


def migrate(db, contacts_csv, deals_csv):
    """Copy contacts, record each new ID, then point every deal at the new contact ID.
    Returns the IDs of deals whose contact was not found, for a person to check."""
    unmatched = []
    with db:  # one transaction: all or nothing
        for row in legacy_rows(contacts_csv):
            cur = db.execute(
                "INSERT INTO contacts (full_name, email, phone) VALUES (?, ?, ?)",
                (row["FullName"].strip(), row["Email"].strip() or None, clean_phone(row["Phone"])),
            )
            db.execute("INSERT INTO id_map VALUES ('Contacts', ?, ?)", (int(row["ContactID"]), cur.lastrowid))

        for row in legacy_rows(deals_csv):
            found = db.execute(
                "SELECT new_id FROM id_map WHERE source_table = 'Contacts' AND legacy_id = ?",
                (int(row["ContactID"]),),
            ).fetchone()
            if found is None:
                unmatched.append(int(row["DealID"]))
                continue
            cur = db.execute(
                "INSERT INTO deals (contact_id, title, amount) VALUES (?, ?, ?)",
                (found[0], row["Title"], row["Amount"]),
            )
            db.execute("INSERT INTO id_map VALUES ('Deals', ?, ?)", (int(row["DealID"]), cur.lastrowid))
    return unmatched
