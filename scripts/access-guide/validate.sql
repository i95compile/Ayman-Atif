-- 1. Row counts. Compare with the same counts taken in Access.
SELECT 'contacts' AS table_name, COUNT(*) AS row_count FROM contacts
UNION ALL
SELECT 'deals', COUNT(*) FROM deals;

-- 2. Totals. The sum of every amount should match Access to the cent.
SELECT SUM(amount) AS total_amount FROM deals;

-- 3. Orphans: deals that point at no contact. Should return no rows.
SELECT d.id, d.contact_id
FROM deals d
LEFT JOIN contacts c ON c.id = d.contact_id
WHERE c.id IS NULL;

-- 4. Per contact, by old ID: number of deals and their total.
SELECT m.legacy_id, COUNT(d.id) AS deal_count, SUM(d.amount) AS deal_total
FROM id_map m
JOIN deals d ON d.contact_id = m.new_id
WHERE m.source_table = 'Contacts'
GROUP BY m.legacy_id
ORDER BY m.legacy_id;
