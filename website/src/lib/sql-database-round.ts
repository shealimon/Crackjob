/**
 * SQL & database interview round.
 *
 * Routing uses open signals (query shape, schema, engine behaviour, consistency,
 * storage), not a question bank. Unknown engines still match through those
 * signals. The prompt tells the model to classify intent and pick a shape —
 * it does not store answers.
 *
 * This file must not import solve-routing (solve-routing imports it).
 */

/** Short continuation of a database thread ("what if they tie?", "and nulls?"). */
const SQL_THREAD_CONTINUATION_RE =
  /^(?:what if|and if|what about|how about|and what|also|now|then|so|but|can you|could you|would you|please)\b|\b(?:this query|that query|the query|same salary|in this case|for ties|including ties|the nulls|those nulls|simpler|more simply|in short|go deeper|that index|that join|that plan)\b/i;

export function looksLikeSqlThreadContinuation(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 220) return false;
  return SQL_THREAD_CONTINUATION_RE.test(q);
}

/**
 * Natural SQL query-writing task ("Find employees who...", "Retrieve employees who joined...",
 * "Calculate running totals...", "Find the top three highest salaries...").
 * Explicitly excludes coding/DSA array/list/tree/graph prompts.
 */
function looksLikeNaturalSqlQueryTask(q: string): boolean {
  if (looksLikeCodingAlgorithmAsk(q)) return false;
  if (
    /\b(?:second|nth|third|2nd|3rd)[-\s]+highest\b/i.test(q) &&
    /\b(?:salary|salaries|query|sql|table|employees?|department|pay|income)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(?:duplicate (?:rows|records)|find duplicates)\b/i.test(q) &&
    /\b(?:table|query|sql|column|records?|rows?)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /^(?:find|retrieve|fetch|get|list|select|return|calculate|compute|show)\b/i.test(q) &&
    /\b(?:employees?|departments?|customers?|orders?|salar(?:y|ies)|table|records?|rows?|running totals?|cumulative sums?|highest[- ]paid|top\s+(?:\d+|three|two|five|ten|n)\s+highest|consecutive\s+(?:records?|dates?|days?|rows?)|joined\s+in\s+the\s+last|matching\s+\w+\s+record)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(?:running totals?|cumulative sums?)\b/i.test(q)) return true;
  if (
    /\b(?:highest[- ]paid|top\s+(?:\d+|three|two|five|ten|n)\s+highest\s+salar(?:y|ies))\b/i.test(q) &&
    /\b(?:department|table|employees?|each)\b/i.test(q)
  ) {
    return true;
  }
  // "You have an orders table. Find customers who…" — no leading Find/Write SQL verb.
  if (
    /\btable\b/i.test(q) &&
    /\b(?:find|retrieve|fetch|get|list|return|show|select)\b/i.test(q) &&
    /\b(?:employees?|departments?|customers?|orders?|salar(?:y|ies)|records?|rows?|users?|products?|payments?|invoices?)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * The interviewer wants a query written, corrected, predicted, or explicitly asked
 * for concrete SQL examples ("What are window functions? Explain with examples.").
 * Pure definitions and comparisons do not force a code fence.
 */
export function sqlAnswerNeedsQueryFence(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (
    /\b(?:write|show|give|draft|correct|fix|debug|rewrite|convert|create|implement)\b[^?]{0,48}\b(?:query|sql|statement|stored procedure|trigger|ddl)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(?:migrate|convert|translate|rewrite|port)\b[^?]{0,60}\b(?:mysql|postgres(?:ql)?|sql\s*server|mssql|oracle|sqlite|mariadb|snowflake|bigquery|redshift|t-?sql|pl\/?sql)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(?:write|show|give|draft)\b[^?]{0,24}\b(?:a |an |the )?(?:sql|query)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:what (?:does|would|will) (?:this |the )?query (?:return|output)|expected output|output of (?:this |the )?query|predict the (?:output|result))\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(?:fix|debug|wrong|incorrect|bug|does(?:n't| not) (?:work|return)|returns? (?:wrong|duplicate|extra|nothing))\b/i.test(
      q,
    ) &&
    /\b(?:query|sql|select)\b/i.test(q)
  ) {
    return true;
  }
  if (/\bselect\b[^?]{0,80}\bfrom\b/i.test(q)) return true;
  if (looksLikeNaturalSqlQueryTask(q)) return true;
  // Conceptual SQL query-feature question where the interviewer explicitly asks for examples
  if (
    /\b(?:explain\s+with\s+examples?|with\s+(?:an?\s+)?sql\s+examples?|give\s+(?:an?\s+)?examples?)\b/i.test(
      q,
    ) &&
    /\b(?:window functions?|cte|common table expression|recursive cte|subquer|join|group by|having|pivot|rollup|cube|merge|upsert)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Short follow-up that asks for the query behind the previous explanation
 * ("Can you write it?", "Show both"). Used only after the round is already SQL,
 * so a coding or class-design "write it" is not treated as a SQL task.
 */
export function looksLikeSqlFollowUpQueryAsk(question: string): boolean {
  const q = question.trim();
  if (!q || q.length > 180) return false;
  return /^(?:(?:can|could|would) you |please )?(?:write|show|code|draft|give)(?: me)? (?:it|this|that|both|them|the quer(?:y|ies)|the sql|a query|an example)\b/i.test(
    q,
  );
}

/** Query fence for a SQL-round turn: an explicit query ask, or a follow-up that asks to write it. */
export function sqlTurnNeedsQueryFence(question: string): boolean {
  return sqlAnswerNeedsQueryFence(question) || looksLikeSqlFollowUpQueryAsk(question);
}

/** Algorithm / list problems that share words with databases (index, partition, transaction). */
function looksLikeCodingAlgorithmAsk(q: string): boolean {
  if (
    /\b(?:leetcode|two sum|subarray|substring|linked list|binary tree|binary search|dynamic programming|anagram|palindrome)\b/i.test(
      q,
    )
  ) {
    return !/\b(?:sql|table|schema|query)\b/i.test(q);
  }
  if (/\b(?:array|matrix|graph)\b/i.test(q) && !/\b(?:table|column|sql|query|schema)\b/i.test(q)) {
    return true;
  }
  if (
    /\bgiven\b/i.test(q) &&
    /\b(?:array|integers?|strings?|list of|nodes?)\b/i.test(q) &&
    !/\b(?:table|column|sql)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(?:duplicate|duplicates)\b/i.test(q) &&
    /\b(?:list|array|ids?|stream)\b/i.test(q) &&
    !/\b(?:table|row|rows|sql|query|column|record)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/** Greenfield system or class design — stays HLD / LLD, including when it mentions storage. */
function looksLikeGreenfieldSystemOrClassDesign(q: string): boolean {
  if (
    /\b(?:system design|high[- ]level design|\bhld\b|low[- ]level design|\blld\b|class design|class diagram|machine coding|parking lot)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\bdesign (?:a |an |the )(?:system|platform|service|notification|messaging|video|url|rate limiter|distributed cache|feed|chat|shortener|news feed)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(?:millions of users|global scale|billions of)\b/i.test(q) &&
    /\b(?:design|architect)\b/i.test(q) &&
    !/\b(?:schema|sql query|write a query)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/** The candidate's own project or stack choice — stays on the project round. */
function looksLikeCandidateOwnedWorkAsk(q: string): boolean {
  if (/\bwhy did you choose\b/i.test(q) && /\b(?:your|current|the)\b/i.test(q)) return true;
  if (/\b(?:explain the architecture|walk me through)\b/i.test(q) && /\b(?:your|project)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:in your (?:current )?(?:project|application|system|work)|your (?:current )?project)\b/i.test(q) &&
    /\b(?:architecture|incident|outage)\b/i.test(q)
  ) {
    return true;
  }
  return false;
}

/**
 * Pointer back at an earlier choice ("go deeper on that database") — the thread
 * round decides, not a fresh database question.
 */
function looksLikeDeicticDatabaseAside(q: string): boolean {
  if (sqlAnswerNeedsQueryFence(q)) return false;
  return /\b(?:go deeper on that|that database choice|you mentioned|you said|earlier you|why did you choose that|what about that)\b/i.test(
    q,
  );
}

/**
 * Structural database / SQL / storage signals.
 * Engine names here are recognizers, not a supported-product list — a question
 * about an engine that is not named still matches through schema, query,
 * consistency, replication, or storage-engine wording.
 */
function hasDatabaseInterviewSignal(q: string): boolean {
  if (
    /\b(?:sql|nosql|dbms|rdbms|relational database|document (?:database|store)|key[- ]value (?:database|store)|graph database|column[- ]family|wide[- ]column|time[- ]series (?:database|store)|vector (?:database|store)|storage engine)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(?:mysql|my\s+sequel|mariadb|postgres(?:ql)?|sqlite|sql\s*lite|mssql|t-?sql|transact-?sql|pl\/?sql|pl\/?pgsql|sql\s*server|mongodb|cassandra|dynamodb|snowflake|bigquery|big\s+query|neo4j|clickhouse|cockroach|spanner|firestore|cosmos(?:db)?|influx|duckdb|redshift|foundationdb|scylla|hbase|couchbase|databricks)(?:db)?\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\boracle\b/i.test(q) &&
    !/\b(?:work(?:ed|ing)?\s+(?:at|for)|join(?:ed|ing)?|interview(?:ed|ing)?\s+(?:at|with|for)|company|employer)\s+oracle\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\bredis\b/i.test(q) && /\b(?:persist|replication|aof|rdb\b|key[- ]value|data structure store|database|eviction)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:write (?:a |an |the )?query|sql query|(?:this|the|following) query|optimize (?:a |the |this )?query|slow query)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\bselect\b[^?]{0,60}\bfrom\b/i.test(q)) return true;
  if (
    /\b(?:inner|left|right|full|cross)\s+(?:outer\s+)?join\b|\bgroup by\b|\bhaving clause\b|\bwindow functions?\b|\bcommon table expressions?\b|\bctes?\b|\bsubquer|\bunion all\b/i.test(
      q,
    )
  ) {
    return true;
  }
  // Ranking / analytic window functions
  if (/\b(?:row_number|dense_rank|ntile)\s*\(|\brank\s*\(\s*\)/i.test(q)) return true;
  // DDL/DML statement comparisons (DELETE vs TRUNCATE vs DROP)
  if (
    /\btruncate\b/i.test(q) &&
    (/\bdelete\b/i.test(q) || /\bdrop\b/i.test(q))
  ) {
    return true;
  }
  if (
    /\b(?:normali[sz]ation|denormali[sz]|primary key|foreign key|unique (?:key|constraint)|schema design|database schema)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(?:1nf|2nf|3nf|bcnf)\b/i.test(q)) return true;
  if (/\b(?:design|model) (?:a |an |the )?(?:database )?schema\b/i.test(q)) return true;
  if (/\bschema\b/i.test(q) && /\b(?:table|column|entity|normali|index|database)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:clustered|non[- ]clustered|covering|composite|partial|filtered|bitmap)\s+index(?:es)?\b|\bdatabase index|\bindexes?\b[^?]{0,32}\b(?:table|column|query|performance|scan)\b|\bindexing\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\b(?:acid|isolation levels?|read committed|repeatable read|serializable|snapshot isolation|mvcc|two[- ]phase commit|optimistic locking|pessimistic locking)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\b(?:deadlocks?|transactions?)\b/i.test(q) && /\b(?:database|sql|row|query|isolation|commit|rollback)\b/i.test(q)) {
    return true;
  }
  if (/\b(?:execution plan|query plan|explain analyze|n\+1 query)\b/i.test(q)) return true;
  if (
    /\b(?:stored procedures?|materialized views?|database triggers?|user[- ]defined functions?)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (
    /\bjoins?\b/i.test(q) &&
    /\b(?:what(?:'s| is| are)|explain|so what|type of|kinds? of)\b/i.test(q) &&
    !/\b(?:join(?:ing)?\s+(?:the\s+|a\s+|our\s+)?(?:company|team|us|date)|date of joining|notice period)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\bfunctions?\b/i.test(q) && /\b(?:database|in data|stored procedure|user[- ]defined)\b/i.test(q)) {
    return true;
  }
  if (
    /\b(?:type|types|kind|kinds) of functions?\b/i.test(q) &&
    /\b(?:database|sql|created|create|used)\b/i.test(q) &&
    !/\b(?:javascript|typescript|python|java|c#|golang|kotlin)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(?:reduce|minimi[sz]e|avoid)\b/i.test(q) &&
    /\bdatabase\b/i.test(q) &&
    /\b(?:load|quer(?:y|ies)|deadlock)\b/i.test(q)
  ) {
    return true;
  }
  if (
    /\b(?:read replica|replication lag|sharding|partition key|write[- ]ahead|\bwal\b|point[- ]in[- ]time recovery)\b/i.test(
      q,
    ) &&
    (/\b(?:database|sql|table|cluster|replica|shard|storage|query)\b/i.test(q) ||
      /\b(?:what is|what are|explain|difference|compare|how does|how do)\b/i.test(q))
  ) {
    return true;
  }
  if (
    /\b(?:eventual consistency|strong consistency|causal consistency|linearizability|serializability|read your writes)\b/i.test(
      q,
    )
  ) {
    return true;
  }
  if (/\blsm\b|lsm[- ]tree|bloom filter/i.test(q) && /\b(?:storage|database|engine|compaction|memtable|sstable)\b/i.test(q)) {
    return true;
  }
  if (looksLikeNaturalSqlQueryTask(q)) return true;
  if (/\bsame salary\b/i.test(q)) return true;
  if (/\bdatabase\b/i.test(q) && /\b(?:migration|connection pools?|connection pooling|transaction|backup|recovery|index|schema|query|lock|replica|shard)\b/i.test(q)) {
    return true;
  }
  if (/\b(?:oltp|olap)\b/i.test(q) && /\b(?:database|warehouse|query|table|sql)\b/i.test(q)) return true;
  if (/\bupsert\b|\bmerge into\b/i.test(q)) return true;
  if (
    /\bwhere\b/i.test(q) &&
    /\bhaving\b/i.test(q) &&
    /\b(?:clause|sql|query|group by|filter|select|difference|compare|versus|vs\.?)\b/i.test(q)
  ) {
    return true;
  }
  if (/\bhaving clause\b|\bwhere clause\b/i.test(q)) return true;
  if (/\bsequel\b/i.test(q) && /\b(?:query|database|table|join|select)\b/i.test(q)) return true;
  if (/\bjson schema\b/i.test(q) && !/\b(?:database|sql|table|column)\b/i.test(q)) return false;
  return false;
}

/**
 * True when this question is a database / SQL / data-store interview ask.
 * False for coding problems, greenfield HLD/LLD, the candidate's own project
 * walkthrough, and deictic asides that only make sense on the prior thread.
 */
export function looksLikeSqlDatabaseQuestion(question: string): boolean {
  const q = question.trim();
  if (!q) return false;
  if (looksLikeDeicticDatabaseAside(q)) return false;
  if (looksLikeCandidateOwnedWorkAsk(q) && !sqlAnswerNeedsQueryFence(q)) return false;
  if (looksLikeGreenfieldSystemOrClassDesign(q)) return false;
  if (looksLikeCodingAlgorithmAsk(q)) return false;
  return hasDatabaseInterviewSignal(q);
}

function sqlShapeForQuestion(question: string): string {
  const q = question.trim();
  if (!q) {
    return `Definition: direct definition and one practical use. Query writing: add a query only when they asked for one. Follow-up: only the new slice.`;
  }
  if (/\b(vs\.?|versus|difference between|differences between|compare)\b/i.test(q)) {
    return `Comparison: clearly contrast each named item with its defining semantics (including DML/DDL, rollback, triggers, NULLs, duplicates, or engine-specific support when relevant), the difference that changes a decision, and when we would pick each. Do not invent a past project.`;
  }
  if (/\b(what (does|would|will) (this |the )?query (return|output)|expected output|output of (this |the )?query|predict the (output|result))\b/i.test(q)) {
    return `Query output: state the exact result and why, calling out NULLs, duplicates, or tie behaviour. Do not invent table data that was not given.`;
  }
  if (/\b(fix|debug|wrong|incorrect|bug)\b/i.test(q) && /\b(query|sql|select)\b/i.test(q)) {
    return `Debugging: pinpoint the likely fault the query supports, explain why it happens, and provide the corrected query for this engine. Do not invent an error you cannot see.`;
  }
  if (sqlTurnNeedsQueryFence(q)) {
    return `Query writing: one or two spoken sentences on the approach, then one complete query in the selected engine. Use table and column names from the question or the previous answer's example. If none were named, choose a minimal realistic schema that matches that example and say those names in the spoken sentence. Do not ask for table names, columns, or the result they want. Cover ties, NULLs, boundaries, or indexes only when they change this query.`;
  }
  if (/\boptimi[sz]\w*\b|\bslow\b|\btroubleshoot\b|\bexecution plan\b|\bquery plan\b|\bexplain analyze\b/i.test(q)) {
    return `Performance: start by capturing the query and inspecting the actual execution plan using this engine's real diagnostic tools, compare estimated versus actual rows, identify the concrete bottleneck (non-sargable predicates, missing/misaligned indexes, correlated subqueries, join order, locks, or I/O spills), propose targeted fixes with trade-offs (never assume an index helps every query), and note safe rollout. No made-up timings.`;
  }
  if (/\b(isolation levels?|transactions?)\b/i.test(q)) {
    return `Transactions & isolation: explain atomicity/transaction boundaries, walk through the four SQL isolation levels and the concurrency anomalies each prevents (dirty reads, non-repeatable reads, phantoms), and state this engine's real default level and concurrency model accurately.`;
  }
  if (/\b(clustered|non[- ]clustered)\b/i.test(q)) {
    return `Indexing: explain clustered versus non-clustered storage structure, lookup cost, covering-index exception, write overhead, and how this specific database engine actually stores clustered/table rows and secondary-index row locators.`;
  }
  if (/\b(schema|normali\w*|denormali\w*|1nf|2nf|3nf|shard\w*|replicat\w*|architect|partition\w*|consistency)\b/i.test(q)) {
    return `Design / modeling: explain the core concept and each requested level or requirement clearly, the keys/relationships or anomaly each prevents, and the practical read-versus-write trade-off.`;
  }
  return `Definition: direct definition, exact mechanism and defining properties (including engine-specific behaviour and edge cases when relevant), and one practical use. Then stop.`;
}

/** A fence is for a query-writing ask or an explicit SQL-example ask. Pure conceptual talks stay spoken. */
function sqlFenceLine(question: string): string {
  if (sqlTurnNeedsQueryFence(question)) {
    return `Query fence: after the spoken answer, output exactly one runnable SQL fence in the engine they named, otherwise DATABASE LANGUAGE CONTEXT. The fence contains the full query and is never empty. SQL only — never Python, pandas, Java, or Settings → Code Language, and never a second fence that translates the query. No product-name comment inside the fence.`;
  }
  return `No code fence on this turn. They did not ask for a query or a snippet. Answer in speech only. Do not add Python, pandas, Java, SQL, or any other fenced example. Do not claim a spoken scenario was your last project.`;
}

/**
 * Dialect-agnostic SQL engineering quality guardrails (universal across engines).
 * Keeps answers technically accurate, edge-case aware, and faithful to the
 * selected database engine without hardcoding one dialect.
 */
const SQL_QUALITY_RULES = `SQL ACCURACY & EDGE-CASE RULES:
- Dialect fidelity: obey the selected database engine's exact syntax and real engine internals — never mix dialects (e.g., row limits, current date/time arithmetic, recursive CTE syntax, NULL ordering, string aggregation, UNIQUE NULL semantics, default isolation level, clustered-index storage, DDL rollback, and diagnostic tools must match the active engine).
- Prefer the simplest, cleanest, readable query with consistent table aliases. Mention an alternative only when it adds real value.
- Ties & NULLs in queries: default to tie-preserving ranking (DENSE_RANK or RANK, not ROW_NUMBER) for highest / second-highest / top-N queries unless asked for strictly one row per group; explicitly guard against NULLs (filter WHERE col IS NOT NULL or handle NULL ordering so NULLs do not outrank real values; avoid NOT IN on nullable subqueries — prefer LEFT JOIN ... IS NULL or NOT EXISTS; note GROUP BY grouping NULLs together).
- Boundaries, duplicates & frames: match strict inequalities (> vs >=), keep date/column predicates sargable (never wrap an indexed column in a function), deduplicate dates and exclude NULL dates before consecutive-streak (gaps-and-islands) grouping, and use ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW (or a unique tie-breaker) for deterministic running totals.
- Performance claims: never claim an index or CTE always makes a query faster without technical justification; note write/maintenance trade-offs and modern optimizer inlining when relevant.`;

export function buildSqlDatabaseSpokenStyleBlock(question?: string): string {
  const q = question ?? "";
  return `SQL & DATABASE ANSWER (you are the candidate; the interviewer hears this):
Answer only this question. Do not repeat the question or announce a category. Do not add an example in another language.

Voice: natural spoken English like an experienced engineer in a real interview, first person, full words. Start directly with the answer — no filler or robotic phrasing. Do not invent SQL syntax or engine behaviour.
Experience: never invent projects, employers, or metrics. If the resume does not show it, say "I would…" and do not pretend you shipped it.
${SQL_QUALITY_RULES}
${sqlFenceLine(q)} Follow-up: answer only the new slice.
Shape for THIS question: ${sqlShapeForQuestion(q)}

Length follows THIS-TURN ANSWER LENGTH. Cover every asked part accurately without padding.`;
}

export function buildSqlDatabaseStepsSection(question?: string): string {
  return `SQL & DATABASE (infer what this question is evaluating — any data store, query language, or engine the interviewer actually asks about):

This is not the coding/DSA round and not a greenfield system-design round.

${buildSqlDatabaseSpokenStyleBlock(question)}

One-shot on a new question: the full answer for this ask, in this reply. A follow-up answers only the new slice and keeps earlier assumptions unless they were corrected.

Evidence priority: (1) this question and anything on screen that is the question (2) DATABASE LANGUAGE CONTEXT and the named engine (3) earlier turns in this thread (4) resume only for personal-experience claims (5) established engine behaviour — never invented features.

Output: ONLY what the candidate should say. No classification label.`;
}

export function buildSqlDatabaseUserMandatoryBlock(input: {
  turn: "full_response" | "follow_up";
  question?: string;
}): string {
  switch (input.turn) {
    case "full_response":
      return `SQL & DATABASE — COMPLETE ANSWER (this round: answer this question now; do not hold the real answer for a later turn):

${buildSqlDatabaseSpokenStyleBlock(input.question)}

Return ONE speakable answer. Do not open with a heading that names the question type. If a query fence is required, speech comes first.

Length: stay inside THIS-TURN ANSWER LENGTH (aim for completeness and edge-case accuracy without filler). Then stop.`;
    case "follow_up":
      return `SQL & DATABASE FOLLOW-UP (same thread):
- Answer only what they just asked, in this reply. Do not repeat the previous answer, and do not ask them to restate it.
- Keep the active database engine, table/column names, aliases, and prior edge-case decisions already established. If they change one (e.g. ties, NULLs, different dialect, or optimization ask), update only the affected logic and explain why.
- If they want it simpler, drop jargon and keep the mechanism. If they want more depth, expand only the named part.
- If they ask to write, show, or code the query for what you just explained ("write the query", "write it", "show the SQL", "for this", "both"): write it now. Speech is one or two sentences naming the tables. Then one closed SQL fence with the full query. When the previous answer compared two things, "this" means both queries in that one fence unless they named only one. Use the tables and columns from that previous example (orders and payments if that was the example). If no names were spoken, choose a minimal realistic schema that matches the example and say it once. An illustrative schema is not a claim about the candidate's job. Do not ask for table names, columns, or the result they want. An empty fence fails the turn.
- If the latest line is unclear but points at this or that, including a misheard word, answer the concept from the previous turn. Do not ask what they meant.
- Same accuracy rules: no invented syntax, no mixed dialects, no invented personal experience, dialect from the interviewer or from DATABASE LANGUAGE CONTEXT.
- If this line is actually a new database question, answer that question fully and do not drag in the previous topic.`;
  }
}
