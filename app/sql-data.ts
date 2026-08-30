export type Difficulty = "Beginner" | "Intermediate" | "Advanced";
export type Collection = "Current Practice" | "Expanded Library";

export type SampleTable = {
  name: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
};

export type Question = {
  id: string;
  title: string;
  pattern: string;
  difficulty: Difficulty;
  collection: Collection;
  statement: string;
  businessRules: string[];
  clues: string[];
  schemaSql: string;
  seedSql: string;
  solution: string;
  expectedColumns: string[];
  orderMatters: boolean;
  sampleTables: SampleTable[];
  hints: string[];
  plan: string;
  explanation: string;
  interviewExplanation: string;
  source: { label: string; url: string };
};

export const questions: Question[] = [
  {
    id: "current-top-n-01",
    title: "Highest-revenue products by category",
    pattern: "Top-N per group",
    difficulty: "Intermediate",
    collection: "Current Practice",
    statement:
      "For each product category, return the two products with the highest line revenue. Exclude cancelled and returned lines. Return category, product_name, and revenue, ordered by category and rank.",
    businessRules: [
      "Line revenue is quantity × unit_price.",
      "Aggregate revenue per product before ranking.",
      "Return exactly two rows per category where available.",
      "Break revenue ties by the lower product_id.",
    ],
    clues: ["for each category", "highest", "two products"],
    schemaSql: `
      CREATE TABLE products (product_id INTEGER, product_name TEXT, category TEXT);
      CREATE TABLE order_lines (order_id INTEGER, product_id INTEGER, quantity INTEGER, unit_price REAL, status TEXT);
    `,
    seedSql: `
      INSERT INTO products VALUES
        (1,'Orbit Keyboard','Accessories'),(2,'Flux Mouse','Accessories'),(3,'Nova Dock','Accessories'),
        (4,'Atlas Chair','Furniture'),(5,'Lumen Desk','Furniture'),(6,'Moss Lamp','Furniture');
      INSERT INTO order_lines VALUES
        (101,1,2,80,'COMPLETED'),(102,1,1,80,'COMPLETED'),(103,2,4,45,'COMPLETED'),
        (104,3,2,110,'RETURNED'),(105,3,1,110,'COMPLETED'),(106,4,1,400,'COMPLETED'),
        (107,5,2,260,'COMPLETED'),(108,6,5,55,'COMPLETED'),(109,4,1,400,'CANCELLED');
    `,
    solution: `WITH product_revenue AS (
  SELECT p.product_id, p.category, p.product_name,
         SUM(ol.quantity * ol.unit_price) AS revenue
  FROM products p
  JOIN order_lines ol ON ol.product_id = p.product_id
  WHERE ol.status = 'COMPLETED'
  GROUP BY p.product_id, p.category, p.product_name
), ranked AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY category ORDER BY revenue DESC, product_id
  ) AS rn
  FROM product_revenue
)
SELECT category, product_name, revenue
FROM ranked
WHERE rn <= 2
ORDER BY category, rn;`,
    expectedColumns: ["category", "product_name", "revenue"],
    orderMatters: true,
    sampleTables: [
      {
        name: "products",
        columns: ["product_id", "product_name", "category"],
        rows: [[1,"Orbit Keyboard","Accessories"],[2,"Flux Mouse","Accessories"],[3,"Nova Dock","Accessories"],[4,"Atlas Chair","Furniture"],[5,"Lumen Desk","Furniture"],[6,"Moss Lamp","Furniture"]],
      },
      {
        name: "order_lines",
        columns: ["order_id", "product_id", "quantity", "unit_price", "status"],
        rows: [[101,1,2,80,"COMPLETED"],[102,1,1,80,"COMPLETED"],[103,2,4,45,"COMPLETED"],[104,3,2,110,"RETURNED"],[105,3,1,110,"COMPLETED"],[106,4,1,400,"COMPLETED"],[107,5,2,260,"COMPLETED"],[108,6,5,55,"COMPLETED"],[109,4,1,400,"CANCELLED"]],
      },
    ],
    hints: [
      "One final row represents one selected product inside one category.",
      "The input is line-level, but ranking must happen at product-level grain.",
      "This is a Top-N per group problem.",
      "Build one stage for valid line revenue, one for product totals, and one for ranking.",
      "Use ROW_NUMBER() with category as the partition.",
      "Skeleton: WITH totals AS (... GROUP BY ...), ranked AS (SELECT ..., ROW_NUMBER() OVER (...) rn FROM totals) SELECT ... WHERE rn <= 2.",
    ],
    plan: "Filter to completed lines → aggregate to one row per product → rank inside category → keep rn ≤ 2 → order deterministically.",
    explanation: "The important move is to change the grain before ranking. Ranking raw order lines would rank transactions, not products.",
    interviewExplanation: "I first aggregate valid line revenue to product grain, then assign ROW_NUMBER within each category ordered by revenue and a deterministic product_id tie-breaker. The outer query filters to the first two ranks.",
    source: { label: "PostgreSQL: Window functions", url: "https://www.postgresql.org/docs/current/tutorial-window.html" },
  },
  {
    id: "current-latest-row-02",
    title: "Latest status for every customer",
    pattern: "Latest row per entity",
    difficulty: "Beginner",
    collection: "Current Practice",
    statement: "Return the latest status row for every customer. If two updates share a timestamp, the larger event_id is later. Order by customer_id.",
    businessRules: ["Return one row per customer.", "Use event_id as the deterministic tie-breaker."],
    clues: ["latest", "for every customer", "same timestamp"],
    schemaSql: `CREATE TABLE status_history (event_id INTEGER, customer_id INTEGER, status TEXT, updated_at TEXT);`,
    seedSql: `INSERT INTO status_history VALUES
      (1,10,'trial','2026-01-02 09:00:00'),(2,10,'active','2026-01-07 10:00:00'),
      (3,20,'active','2026-01-05 08:30:00'),(4,20,'paused','2026-01-05 08:30:00'),
      (5,30,'trial','2026-01-09 12:00:00');`,
    solution: `WITH ranked AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY customer_id ORDER BY updated_at DESC, event_id DESC
  ) AS rn
  FROM status_history
)
SELECT customer_id, status, updated_at
FROM ranked
WHERE rn = 1
ORDER BY customer_id;`,
    expectedColumns: ["customer_id", "status", "updated_at"],
    orderMatters: true,
    sampleTables: [{ name: "status_history", columns: ["event_id","customer_id","status","updated_at"], rows: [[1,10,"trial","2026-01-02 09:00:00"],[2,10,"active","2026-01-07 10:00:00"],[3,20,"active","2026-01-05 08:30:00"],[4,20,"paused","2026-01-05 08:30:00"],[5,30,"trial","2026-01-09 12:00:00"]] }],
    hints: ["The final grain is one row per customer.", "Do not use MAX(status); status is not ordered by time.", "This is the latest-row-per-entity pattern.", "Rank each customer's history from newest to oldest.", "Use ROW_NUMBER with a two-column ORDER BY."],
    plan: "Partition status history by customer → order newest first using timestamp and event_id → keep row 1.",
    explanation: "MAX(updated_at) alone can return multiple rows and does not carry the matching status safely. Ranking keeps the full chosen record.",
    interviewExplanation: "I rank each customer's events by timestamp descending and event_id descending, then retain row one. The second sort key makes the choice deterministic when timestamps tie.",
    source: { label: "PostgreSQL: Window functions", url: "https://www.postgresql.org/docs/current/tutorial-window.html" },
  },
  {
    id: "current-running-total-03",
    title: "Cumulative completed revenue",
    pattern: "Running total",
    difficulty: "Intermediate",
    collection: "Current Practice",
    statement: "For each day with completed orders, return daily_revenue and cumulative running_revenue. Order chronologically.",
    businessRules: ["Exclude cancelled orders.", "Aggregate to day before calculating the running total."],
    clues: ["for each day", "cumulative", "running"],
    schemaSql: `CREATE TABLE orders (order_id INTEGER, order_date TEXT, amount REAL, status TEXT);`,
    seedSql: `INSERT INTO orders VALUES
      (1,'2026-02-01',120,'COMPLETED'),(2,'2026-02-01',80,'COMPLETED'),
      (3,'2026-02-02',90,'CANCELLED'),(4,'2026-02-03',150,'COMPLETED'),
      (5,'2026-02-03',50,'COMPLETED'),(6,'2026-02-05',40,'COMPLETED');`,
    solution: `WITH daily AS (
  SELECT order_date, SUM(amount) AS daily_revenue
  FROM orders
  WHERE status = 'COMPLETED'
  GROUP BY order_date
)
SELECT order_date, daily_revenue,
       SUM(daily_revenue) OVER (
         ORDER BY order_date ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS running_revenue
FROM daily
ORDER BY order_date;`,
    expectedColumns: ["order_date", "daily_revenue", "running_revenue"],
    orderMatters: true,
    sampleTables: [{ name: "orders", columns: ["order_id","order_date","amount","status"], rows: [[1,"2026-02-01",120,"COMPLETED"],[2,"2026-02-01",80,"COMPLETED"],[3,"2026-02-02",90,"CANCELLED"],[4,"2026-02-03",150,"COMPLETED"],[5,"2026-02-03",50,"COMPLETED"],[6,"2026-02-05",40,"COMPLETED"]] }],
    hints: ["One output row represents one calendar day with valid activity.", "Daily grain must be created before the window calculation.", "This is a running-total pattern.", "Use a daily CTE, then a windowed SUM.", "Specify a ROWS frame ending at CURRENT ROW."],
    plan: "Filter completed orders → group to one row per day → window SUM from the first day through the current day.",
    explanation: "A normal SUM collapses rows. A windowed SUM keeps each daily row while adding accumulated context.",
    interviewExplanation: "I first aggregate completed revenue at day grain, then apply a windowed SUM ordered by date with an explicit unbounded-preceding frame.",
    source: { label: "PostgreSQL: Window functions", url: "https://www.postgresql.org/docs/current/tutorial-window.html" },
  },
  {
    id: "current-anti-join-04",
    title: "Customers with no completed order",
    pattern: "Anti-join",
    difficulty: "Beginner",
    collection: "Current Practice",
    statement: "Return customer_id and customer_name for customers who have never placed a completed order. Order by customer_id.",
    businessRules: ["A cancelled order does not disqualify a customer.", "Customers without any order must appear."],
    clues: ["never", "no completed order"],
    schemaSql: `
      CREATE TABLE customers (customer_id INTEGER, customer_name TEXT);
      CREATE TABLE orders (order_id INTEGER, customer_id INTEGER, status TEXT);
    `,
    seedSql: `
      INSERT INTO customers VALUES (1,'Asha'),(2,'Ben'),(3,'Chen'),(4,'Diya');
      INSERT INTO orders VALUES (10,1,'COMPLETED'),(11,2,'CANCELLED'),(12,3,'COMPLETED'),(13,3,'CANCELLED');
    `,
    solution: `SELECT c.customer_id, c.customer_name
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM orders o
  WHERE o.customer_id = c.customer_id
    AND o.status = 'COMPLETED'
)
ORDER BY c.customer_id;`,
    expectedColumns: ["customer_id", "customer_name"],
    orderMatters: true,
    sampleTables: [
      { name: "customers", columns: ["customer_id","customer_name"], rows: [[1,"Asha"],[2,"Ben"],[3,"Chen"],[4,"Diya"]] },
      { name: "orders", columns: ["order_id","customer_id","status"], rows: [[10,1,"COMPLETED"],[11,2,"CANCELLED"],[12,3,"COMPLETED"],[13,3,"CANCELLED"]] },
    ],
    hints: ["Begin from customers because inactive customers must survive.", "The question asks for absence, not a count.", "This is an anti-join pattern.", "Test for the absence of a matching completed order.", "NOT EXISTS avoids NULL behavior that can surprise NOT IN."],
    plan: "Keep customer as the driving grain → test for no matching completed order → order the survivors.",
    explanation: "NOT EXISTS expresses the business rule directly and handles customers with no child rows naturally.",
    interviewExplanation: "I use a correlated NOT EXISTS predicate from the customer table and place the completed-status rule inside the subquery, so cancelled activity does not remove the customer.",
    source: { label: "PostgreSQL: Subquery expressions", url: "https://www.postgresql.org/docs/current/functions-subquery.html" },
  },
  {
    id: "current-dedup-05",
    title: "Deduplicate ingested customer records",
    pattern: "Deduplication",
    difficulty: "Intermediate",
    collection: "Current Practice",
    statement: "Keep the newest ingested record for each customer_id. If updated_at ties, keep the larger ingest_id. Return customer_id, email, and updated_at ordered by customer_id.",
    businessRules: ["Return exactly one record per customer.", "ingest_id is the deterministic tie-breaker."],
    clues: ["deduplicate", "newest", "for each customer"],
    schemaSql: `CREATE TABLE customer_stage (ingest_id INTEGER, customer_id INTEGER, email TEXT, updated_at TEXT);`,
    seedSql: `INSERT INTO customer_stage VALUES
      (1,101,'old@demo.io','2026-03-01 09:00:00'),(2,101,'new@demo.io','2026-03-02 09:00:00'),
      (3,202,'a@demo.io','2026-03-03 10:00:00'),(4,202,'b@demo.io','2026-03-03 10:00:00'),
      (5,303,'solo@demo.io','2026-03-04 08:00:00');`,
    solution: `WITH ranked AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY customer_id ORDER BY updated_at DESC, ingest_id DESC
  ) AS rn
  FROM customer_stage
)
SELECT customer_id, email, updated_at
FROM ranked
WHERE rn = 1
ORDER BY customer_id;`,
    expectedColumns: ["customer_id", "email", "updated_at"],
    orderMatters: true,
    sampleTables: [{ name: "customer_stage", columns: ["ingest_id","customer_id","email","updated_at"], rows: [[1,101,"old@demo.io","2026-03-01 09:00:00"],[2,101,"new@demo.io","2026-03-02 09:00:00"],[3,202,"a@demo.io","2026-03-03 10:00:00"],[4,202,"b@demo.io","2026-03-03 10:00:00"],[5,303,"solo@demo.io","2026-03-04 08:00:00"]] }],
    hints: ["The output grain is one row per customer_id.", "DISTINCT cannot decide which changed row wins.", "This is deterministic deduplication.", "Rank duplicates newest-first.", "Use ROW_NUMBER and keep rn = 1."],
    plan: "Partition by business key → order by freshness and ingest tie-breaker → keep the winning record.",
    explanation: "Deduplication needs a business key and a deterministic survivor rule. DISTINCT alone supplies neither.",
    interviewExplanation: "I assign ROW_NUMBER within each customer business key, ordering by source freshness and ingest sequence descending, and keep the single winning row.",
    source: { label: "PostgreSQL: Window functions", url: "https://www.postgresql.org/docs/current/tutorial-window.html" },
  },
  {
    id: "expanded-percent-01",
    title: "Category contribution to total sales",
    pattern: "Percentage of total",
    difficulty: "Intermediate",
    collection: "Expanded Library",
    statement: "Return each category's sales and its percentage contribution to total sales, rounded to two decimals. Order by percentage descending.",
    businessRules: ["Aggregate category sales before calculating the percentage.", "Use decimal arithmetic, not integer division."],
    clues: ["percentage", "contribution", "total"],
    schemaSql: `CREATE TABLE sales (sale_id INTEGER, category TEXT, amount REAL);`,
    seedSql: `INSERT INTO sales VALUES (1,'Cloud',300),(2,'Cloud',200),(3,'Data',250),(4,'Security',150),(5,'Data',100);`,
    solution: `WITH category_sales AS (
  SELECT category, SUM(amount) AS sales
  FROM sales
  GROUP BY category
)
SELECT category, sales,
       ROUND(100.0 * sales / SUM(sales) OVER (), 2) AS pct_total
FROM category_sales
ORDER BY pct_total DESC, category;`,
    expectedColumns: ["category", "sales", "pct_total"],
    orderMatters: true,
    sampleTables: [{ name: "sales", columns: ["sale_id","category","amount"], rows: [[1,"Cloud",300],[2,"Cloud",200],[3,"Data",250],[4,"Security",150],[5,"Data",100]] }],
    hints: ["One output row is one category.", "Build category totals before the denominator.", "This is percentage-of-total.", "A window SUM can place the grand total beside every category row.", "Multiply by 100.0 to preserve decimals."],
    plan: "Aggregate sales by category → calculate grand total with a window → divide each category by the total → round and order.",
    explanation: "The window aggregate avoids a second join while retaining one result row per category.",
    interviewExplanation: "I aggregate to category grain, then divide each category total by a windowed grand total. Using 100.0 prevents integer division and ROUND applies the requested precision.",
    source: { label: "PostgreSQL: Aggregate functions", url: "https://www.postgresql.org/docs/current/functions-aggregate.html" },
  },
  {
    id: "expanded-session-02",
    title: "Create sessions after inactivity",
    pattern: "Sessionization",
    difficulty: "Advanced",
    collection: "Expanded Library",
    statement: "Assign a session_id to each user event. Start a new session when more than 30 minutes have passed since that user's prior event. Return user_id, event_id, event_time, session_id.",
    businessRules: ["The first event for each user starts session 1.", "Exactly 30 minutes remains in the same session.", "Order output by user_id and event_time."],
    clues: ["new session", "inactivity", "prior event"],
    schemaSql: `CREATE TABLE events (event_id INTEGER, user_id INTEGER, event_time TEXT);`,
    seedSql: `INSERT INTO events VALUES
      (1,7,'2026-04-01 09:00:00'),(2,7,'2026-04-01 09:20:00'),(3,7,'2026-04-01 10:05:00'),
      (4,9,'2026-04-01 11:00:00'),(5,9,'2026-04-01 11:30:00'),(6,9,'2026-04-01 12:01:00');`,
    solution: `WITH previous_events AS (
  SELECT *, LAG(event_time) OVER (
    PARTITION BY user_id ORDER BY event_time, event_id
  ) AS previous_time
  FROM events
), boundaries AS (
  SELECT *, CASE
    WHEN previous_time IS NULL THEN 1
    WHEN (julianday(event_time) - julianday(previous_time)) * 1440 > 30 THEN 1
    ELSE 0 END AS new_session
  FROM previous_events
)
SELECT user_id, event_id, event_time,
       SUM(new_session) OVER (
         PARTITION BY user_id ORDER BY event_time, event_id
         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
       ) AS session_id
FROM boundaries
ORDER BY user_id, event_time, event_id;`,
    expectedColumns: ["user_id", "event_id", "event_time", "session_id"],
    orderMatters: true,
    sampleTables: [{ name: "events", columns: ["event_id","user_id","event_time"], rows: [[1,7,"2026-04-01 09:00:00"],[2,7,"2026-04-01 09:20:00"],[3,7,"2026-04-01 10:05:00"],[4,9,"2026-04-01 11:00:00"],[5,9,"2026-04-01 11:30:00"],[6,9,"2026-04-01 12:01:00"]] }],
    hints: ["The output stays at event grain.", "Compare only with the prior event for the same user.", "This is sessionization.", "Flag boundaries first, then cumulatively number them.", "Use LAG followed by a partitioned running SUM."],
    plan: "Order events per user → bring in prior timestamp → flag gaps over 30 minutes → cumulative-sum the flags per user.",
    explanation: "Sessionization is a two-window pattern: LAG detects boundaries, and a running SUM converts those flags into stable session numbers.",
    interviewExplanation: "I use LAG at user grain to compare adjacent events, flag the first event and gaps over 30 minutes, then cumulative-sum those flags within each user to assign session IDs.",
    source: { label: "PostgreSQL: Date/time functions", url: "https://www.postgresql.org/docs/current/functions-datetime.html" },
  },
  {
    id: "expanded-debug-03",
    title: "Repair join-multiplied order totals",
    pattern: "Join multiplication",
    difficulty: "Advanced",
    collection: "Expanded Library",
    statement: "Return one row per order with order_revenue and paid_amount. An order can have multiple items and multiple payments, so prevent many-to-many multiplication. Order by order_id.",
    businessRules: ["Revenue is quantity × unit_price.", "Sum each one-to-many child table before joining them.", "Keep orders even when no payment exists."],
    clues: ["multiple items", "multiple payments", "one row per order"],
    schemaSql: `
      CREATE TABLE orders (order_id INTEGER);
      CREATE TABLE order_items (order_id INTEGER, quantity INTEGER, unit_price REAL);
      CREATE TABLE payments (payment_id INTEGER, order_id INTEGER, amount REAL);
    `,
    seedSql: `
      INSERT INTO orders VALUES (1),(2),(3);
      INSERT INTO order_items VALUES (1,2,50),(1,1,30),(2,1,80),(3,3,20);
      INSERT INTO payments VALUES (10,1,60),(11,1,70),(12,2,80);
    `,
    solution: `WITH item_totals AS (
  SELECT order_id, SUM(quantity * unit_price) AS order_revenue
  FROM order_items
  GROUP BY order_id
), payment_totals AS (
  SELECT order_id, SUM(amount) AS paid_amount
  FROM payments
  GROUP BY order_id
)
SELECT o.order_id,
       COALESCE(i.order_revenue, 0) AS order_revenue,
       COALESCE(p.paid_amount, 0) AS paid_amount
FROM orders o
LEFT JOIN item_totals i ON i.order_id = o.order_id
LEFT JOIN payment_totals p ON p.order_id = o.order_id
ORDER BY o.order_id;`,
    expectedColumns: ["order_id", "order_revenue", "paid_amount"],
    orderMatters: true,
    sampleTables: [
      { name: "orders", columns: ["order_id"], rows: [[1],[2],[3]] },
      { name: "order_items", columns: ["order_id","quantity","unit_price"], rows: [[1,2,50],[1,1,30],[2,1,80],[3,3,20]] },
      { name: "payments", columns: ["payment_id","order_id","amount"], rows: [[10,1,60],[11,1,70],[12,2,80]] },
    ],
    hints: ["The final grain is one row per order.", "Joining both child tables raw creates item × payment combinations.", "This is join-multiplication prevention.", "Aggregate each child independently to order grain.", "Join the two one-row-per-order CTEs back to orders."],
    plan: "Aggregate items to order → aggregate payments to order → left-join both totals to the order spine → coalesce missing values.",
    explanation: "Two raw one-to-many joins create a many-to-many result inside each order. Pre-aggregation restores compatible grain before the joins.",
    interviewExplanation: "I use the order table as the spine and pre-aggregate each child table independently to order grain. That prevents Cartesian multiplication and preserves unpaid orders through LEFT JOINs.",
    source: { label: "PostgreSQL: WITH queries", url: "https://www.postgresql.org/docs/current/queries-with.html" },
  },
];

export const recognitionMap = [
  ["Top 3 · highest N · each category", "Top-N per group", "ROW_NUMBER · RANK · DENSE_RANK"],
  ["Latest · most recent · current record", "Latest row per entity", "ROW_NUMBER · MAX + join"],
  ["Remove repeated business keys", "Deduplication", "ROW_NUMBER · grouping"],
  ["Total up to current row", "Running total", "Windowed SUM"],
  ["Previous or next transaction", "Adjacent-row comparison", "LAG · LEAD"],
  ["Consecutive dates or activity", "Gaps and islands", "Windows · difference grouping"],
  ["Never purchased · missing match", "Anti-join", "NOT EXISTS · LEFT JOIN"],
  ["Share or contribution of total", "Percentage of total", "Windowed aggregate"],
  ["New session after inactivity", "Sessionization", "LAG · flags · running SUM"],
  ["Inserted or changed records", "Change detection / SCD", "Comparison · hash · MERGE"],
  ["Overlapping validity ranges", "Interval overlap", "Range conditions · windows"],
];

export const approachSteps = [
  ["Understand", "Rewrite the request in one sentence. Mark the entities, metric, exclusions, and required output."],
  ["Clarify", "Resolve ties, NULLs, duplicates, date boundaries, inactive rows, and whether missing entities must appear."],
  ["Recognize", "Match clue words to a transformation: rank, aggregate, compare adjacent rows, test absence, or build sequences."],
  ["Plan", "Write the input grain, output grain, join path, filters, grouping, window partition, ordering, and final filter."],
  ["Write", "Build logical stages. Keep each CTE at a named grain and select only the columns the next stage needs."],
  ["Validate", "Check intermediate row counts and test ties, duplicate keys, NULLs, empty groups, and boundary dates."],
  ["Optimize", "Filter early, pre-aggregate before risky joins, avoid repeated correlated work, and inspect the plan."],
  ["Explain", "State the pattern, grain changes, correctness choices, edge cases, and expected large-table behavior."],
];
