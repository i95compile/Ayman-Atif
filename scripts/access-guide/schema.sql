CREATE TABLE contacts (id INTEGER PRIMARY KEY, full_name TEXT NOT NULL, email TEXT, phone TEXT);
CREATE TABLE deals (id INTEGER PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts (id), title TEXT NOT NULL, amount NUMERIC NOT NULL);
CREATE TABLE id_map (source_table TEXT NOT NULL, legacy_id INTEGER NOT NULL, new_id INTEGER NOT NULL, PRIMARY KEY (source_table, legacy_id));
