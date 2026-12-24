# Code samples from /blog/migrate-microsoft-access-database-to-web-app/. Run from this folder: python test_migrate.py
import csv, sqlite3
from migrate import migrate
db = sqlite3.connect(":memory:")
db.executescript(open("schema.sql").read())
db.execute("PRAGMA foreign_keys = ON")
# Pre-existing rows so new IDs differ from legacy IDs, as they would in a real target.
db.execute("INSERT INTO contacts (full_name) VALUES ('seed')")
unmatched = migrate(db, "Contacts.csv", "Deals.csv")
assert unmatched == [504], unmatched
stmts = [s for s in open("validate.sql").read().split(";") if s.strip()]
counts, total, orphans, per_contact = [db.execute(s).fetchall() for s in stmts]
assert counts == [("contacts", 4), ("deals", 3)], counts   # 4 = seed + 3 migrated
assert abs(total[0][0] - 15450.75) < 1e-9, total
assert orphans == [], orphans
# Same check on the source side (Access query run here against a copy of the CSV).
src = sqlite3.connect(":memory:")
src.execute("CREATE TABLE Deals (DealID INTEGER, ContactID INTEGER, Title TEXT, Amount NUMERIC)")
src.executemany("INSERT INTO Deals VALUES (?,?,?,?)", [tuple(r.values()) for r in csv.DictReader(open("Deals.csv"))])
access = [r for r in src.execute(open("access_check.sql").read()).fetchall() if r[0] != 9999]
assert [(a, b, round(c, 2)) for a, b, c in per_contact] == [(a, b, round(c, 2)) for a, b, c in access], (per_contact, access)
# Every deal still belongs to the right person.
rows = db.execute("SELECT d.title, c.full_name FROM deals d JOIN contacts c ON c.id = d.contact_id ORDER BY d.id").fetchall()
assert rows == [("Website rebuild", "John Smith"), ("Annual support", "Salma Bennani"), ("Hosting", "John Smith")], rows
# New IDs really differ from legacy ones.
assert db.execute("SELECT new_id FROM id_map WHERE legacy_id = 1042").fetchone()[0] == 2
# Orphan query does catch a broken link.
db.execute("PRAGMA foreign_keys = OFF"); db.execute("INSERT INTO deals (contact_id, title, amount) VALUES (77, 'broken', 1)")
assert db.execute(stmts[2]).fetchall() == [(4, 77)]
print("migrate + validation: all checks passed")
