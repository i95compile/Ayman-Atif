SELECT ContactID, Count(*) AS deal_count, Sum(Amount) AS deal_total
FROM Deals
GROUP BY ContactID
ORDER BY ContactID;
