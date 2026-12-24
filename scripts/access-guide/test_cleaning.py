# Code samples from /blog/migrate-microsoft-access-database-to-web-app/. Run from this folder: python test_cleaning.py
from datetime import date
from cleaning import name_key, clean_phone, parse_date, duplicate_candidates

assert name_key("  José   MARTÍN ") == "jose martin"
assert name_key(None) == ""
assert clean_phone("06 12 34 56 78") == "+212612345678"
assert clean_phone("+212 6-61-23-45-67") == "+212661234567"
assert clean_phone("00 33 1 23 45 67 89") == "+33123456789"
assert clean_phone("0161 496 0000", country_code="44") == "+441614960000"
assert clean_phone("612345678") is None
assert clean_phone("") is None
assert clean_phone("ext. 12") is None
assert parse_date("2019-05-02") == (date(2019, 5, 2), None)
assert parse_date("2019-05-02 10:30:00") == (date(2019, 5, 2), None)
assert parse_date("14/03/2019") == (date(2019, 3, 14), None)
assert parse_date("03/14/2019") == (date(2019, 3, 14), None)
assert parse_date("14/03/2019 00:00:00") == (date(2019, 3, 14), None)
assert parse_date("05/05/2019") == (date(2019, 5, 5), None)
assert parse_date("03/04/2019")[0] is None and "swapped" in parse_date("03/04/2019")[1]
assert parse_date("31/02/2019")[1].startswith("not a real date")
assert parse_date("March 3rd")[1].startswith("unknown format")
assert parse_date("") == (None, "empty")
contacts = [
    {"ContactID": 1042, "FullName": "John Smith", "Email": "john@example.com", "Phone": "06 12 34 56 78"},
    {"ContactID": 1043, "FullName": "john  smith", "Email": "JOHN@example.com ", "Phone": ""},
    {"ContactID": 1044, "FullName": "Salma Bennani", "Email": "", "Phone": "+212 6 61 23 45 67"},
    {"ContactID": 1045, "FullName": "Salma BENNANI", "Email": "", "Phone": "0661234567"},
    {"ContactID": 1046, "FullName": "John Smith", "Email": "", "Phone": "0612345678"},
    {"ContactID": 1047, "FullName": "Karim Alaoui", "Email": "", "Phone": ""},
]
assert sorted(duplicate_candidates(contacts)) == [[1042, 1043], [1044, 1045]], duplicate_candidates(contacts)
print("cleaning: all checks passed")
