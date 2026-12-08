/**
 * Reference interview questions for the speech-to-text benchmark.
 *
 * `reference` is the verified transcript: what a careful human transcriber
 * would write for the words that were spoken. Technical names use their written
 * form (C#, .NET, Node.js). Operators stay as words unless the sentence
 * dictates code ("x underscore id"), following the rule that an ambiguous
 * symbol is kept in natural language.
 *
 * `spoken` is only the text handed to a TTS engine when the written form is
 * not read aloud reliably ("C#" → "C sharp"). It is never used for scoring.
 *
 * `critical` lists the tokens whose loss changes the meaning of the question.
 * They are scored separately from WER.
 */

export type CriticalKind =
  | "number"
  | "database"
  | "language"
  | "framework"
  | "cloud"
  | "operator"
  | "identifier"
  | "term";

export type Critical = {
  text: string;
  kind: CriticalKind;
  /** Other renderings that carry the same meaning ("==" for "double equals"). */
  accept?: string[];
};

export type QuestionCategory =
  | "general"
  | "language"
  | "framework"
  | "database"
  | "system_design"
  | "cloud_devops"
  | "concept"
  | "numbers"
  | "symbols"
  | "sql"
  | "code"
  | "behavioral";

export type LengthBucket = "very_short" | "short" | "medium" | "long" | "very_long" | "extended";

export type BenchQuestion = {
  id: string;
  reference: string;
  spoken?: string;
  category: QuestionCategory;
  critical: Critical[];
};

const c = (kind: CriticalKind, text: string, ...accept: string[]): Critical =>
  accept.length ? { kind, text, accept } : { kind, text };
const lang = (text: string, ...accept: string[]) => c("language", text, ...accept);
const fw = (text: string, ...accept: string[]) => c("framework", text, ...accept);
const db = (text: string, ...accept: string[]) => c("database", text, ...accept);
const cloud = (text: string, ...accept: string[]) => c("cloud", text, ...accept);
const num = (text: string, ...accept: string[]) => c("number", text, ...accept);
const op = (text: string, ...accept: string[]) => c("operator", text, ...accept);
const ident = (text: string, ...accept: string[]) => c("identifier", text, ...accept);
const term = (text: string, ...accept: string[]) => c("term", text, ...accept);

export const QUESTIONS: BenchQuestion[] = [
  /* ---------------------------------------------------------------------- */
  /* Very short: 1–5 words                                                   */
  /* ---------------------------------------------------------------------- */
  { id: "q001", category: "language", reference: "What is Python?", critical: [lang("Python")] },
  { id: "q002", category: "concept", reference: "Explain polymorphism.", critical: [term("polymorphism")] },
  { id: "q003", category: "concept", reference: "What is a deadlock?", critical: [term("deadlock")] },
  { id: "q004", category: "cloud_devops", reference: "Why Kubernetes?", critical: [cloud("Kubernetes")] },
  { id: "q005", category: "concept", reference: "What is idempotency?", critical: [term("idempotency")] },
  { id: "q006", category: "concept", reference: "Define garbage collection.", critical: [term("garbage collection")] },
  { id: "q007", category: "database", reference: "What is Redis?", critical: [db("Redis")] },
  { id: "q008", category: "concept", reference: "Explain dependency injection.", critical: [term("dependency injection")] },
  {
    id: "q009",
    category: "symbols",
    reference: "What is C#?",
    spoken: "What is C sharp?",
    critical: [lang("C#")],
  },
  {
    id: "q010",
    category: "symbols",
    reference: "What is .NET?",
    spoken: "What is dot net?",
    critical: [fw(".NET")],
  },
  { id: "q011", category: "general", reference: "Why?", critical: [] },
  { id: "q012", category: "behavioral", reference: "Tell me about yourself.", critical: [] },
  { id: "q013", category: "concept", reference: "TCP versus UDP?", critical: [term("TCP"), term("UDP")] },
  { id: "q014", category: "concept", reference: "What is concurrency?", critical: [term("concurrency")] },

  /* ---------------------------------------------------------------------- */
  /* Short: 6–15 words                                                       */
  /* ---------------------------------------------------------------------- */
  {
    id: "q020",
    category: "language",
    reference: "Explain the difference between lists and tuples in Python.",
    critical: [lang("Python"), term("lists"), term("tuples")],
  },
  {
    id: "q021",
    category: "concept",
    reference: "What is the difference between a process and a thread?",
    critical: [term("process"), term("thread")],
  },
  {
    id: "q022",
    category: "framework",
    reference: "How does dependency injection work in ASP.NET Core?",
    spoken: "How does dependency injection work in ASP dot net core?",
    critical: [fw("ASP.NET Core"), term("dependency injection")],
  },
  {
    id: "q023",
    category: "code",
    reference: "Explain the difference between let, const, and var.",
    critical: [ident("let"), ident("const"), ident("var")],
  },
  {
    id: "q024",
    category: "numbers",
    reference: "Explain the difference between Python 2 and Python 3.",
    critical: [num("Python 2"), num("Python 3")],
  },
  {
    id: "q025",
    category: "numbers",
    reference: "How would you handle a timeout of 30 seconds?",
    critical: [num("30 seconds"), term("timeout")],
  },
  {
    id: "q026",
    category: "database",
    reference: "What is the difference between PostgreSQL and MySQL?",
    critical: [db("PostgreSQL", "Postgres"), db("MySQL")],
  },
  {
    id: "q027",
    category: "code",
    reference: "Explain the difference between is and double equals in Python.",
    critical: [op("double equals", "=="), lang("Python")],
  },
  {
    id: "q028",
    category: "system_design",
    reference: "What are microservices and how do they differ from a monolithic architecture?",
    critical: [term("microservices"), term("monolithic architecture")],
  },
  {
    id: "q029",
    category: "concept",
    reference: "How do you prevent a race condition in multithreading?",
    critical: [term("race condition"), term("multithreading")],
  },
  {
    id: "q030",
    category: "cloud_devops",
    reference: "What is the difference between Docker and Kubernetes?",
    critical: [cloud("Docker"), cloud("Kubernetes")],
  },
  {
    id: "q031",
    category: "code",
    reference: "Explain the difference between Task, Thread, and async await in C#.",
    spoken: "Explain the difference between Task, Thread, and async await in C sharp.",
    critical: [ident("Task"), ident("Thread"), ident("async await"), lang("C#")],
  },
  {
    id: "q032",
    category: "language",
    reference: "How does garbage collection work in Java?",
    critical: [term("garbage collection"), lang("Java")],
  },
  {
    id: "q033",
    category: "language",
    reference: "What is the difference between TypeScript and JavaScript?",
    critical: [lang("TypeScript"), lang("JavaScript")],
  },
  {
    id: "q034",
    category: "system_design",
    reference: "Design a rate limiter that can handle 10,000 requests per second.",
    critical: [num("10,000"), term("rate limiter")],
  },
  {
    id: "q035",
    category: "symbols",
    reference: "Use == to compare the values.",
    spoken: "Use double equals to compare the values.",
    critical: [op("==", "double equals")],
  },
  {
    id: "q036",
    category: "symbols",
    reference: "What does the not equals operator do in SQL?",
    critical: [op("not equals", "!=", "<>", "not equal"), lang("SQL")],
  },
  {
    id: "q037",
    category: "framework",
    reference: "What is the difference between FastAPI, Flask, and Django?",
    critical: [fw("FastAPI"), fw("Flask"), fw("Django")],
  },
  {
    id: "q038",
    category: "cloud_devops",
    reference: "How do you write a CI/CD pipeline using GitHub Actions?",
    spoken: "How do you write a C I C D pipeline using GitHub Actions?",
    critical: [cloud("CI/CD"), cloud("GitHub Actions")],
  },
  {
    id: "q039",
    category: "language",
    reference: "Explain serialization and deserialization in Go and Rust.",
    critical: [term("serialization"), term("deserialization"), lang("Go"), lang("Rust")],
  },
  {
    id: "q040",
    category: "database",
    reference: "What is the difference between SQL Server and Oracle?",
    critical: [db("SQL Server"), db("Oracle")],
  },
  {
    id: "q041",
    category: "framework",
    reference: "How does the event loop work in Node.js?",
    spoken: "How does the event loop work in Node JS?",
    critical: [fw("Node.js", "NodeJS"), term("event loop")],
  },
  {
    id: "q042",
    category: "symbols",
    reference: "What is the difference between C++ and Rust memory management?",
    spoken: "What is the difference between C plus plus and Rust memory management?",
    critical: [lang("C++"), lang("Rust"), term("memory management")],
  },
  {
    id: "q043",
    category: "system_design",
    reference: "Explain horizontal scaling versus vertical scaling.",
    critical: [term("horizontal scaling"), term("vertical scaling")],
  },
  {
    id: "q044",
    category: "system_design",
    reference: "What is a circuit breaker in an API Gateway?",
    critical: [term("circuit breaker"), term("API Gateway")],
  },
  {
    id: "q045",
    category: "database",
    reference: "How do MongoDB, Redis, and SQLite differ?",
    critical: [db("MongoDB"), db("Redis"), db("SQLite")],
  },
  {
    id: "q046",
    category: "numbers",
    reference: "Does HTTPS use port 443 or port 8080 by default?",
    critical: [num("443"), num("8080"), term("HTTPS")],
  },
  {
    id: "q047",
    category: "symbols",
    reference: "What is the output of A + B if both are strings?",
    spoken: "What is the output of A plus B if both are strings?",
    critical: [op("A + B", "A plus B")],
  },
  {
    id: "q048",
    category: "cloud_devops",
    reference: "How do Terraform and Jenkins fit into your deployment process?",
    critical: [cloud("Terraform"), cloud("Jenkins")],
  },
  {
    id: "q049",
    category: "numbers",
    reference: "What changed between PHP 7.4 and PHP 8.2?",
    critical: [num("7.4"), num("8.2"), lang("PHP")],
  },
  {
    id: "q050",
    category: "framework",
    reference: "Compare React and Angular for a large application.",
    critical: [fw("React"), fw("Angular")],
  },
  {
    id: "q051",
    category: "sql",
    reference: "Write a query to find the second highest salary from the employee table using MySQL.",
    critical: [db("MySQL"), term("second highest salary"), ident("employee table")],
  },
  {
    id: "q052",
    category: "sql",
    reference: "Explain the difference between inner join, left join, right join, and full outer join.",
    critical: [term("inner join"), term("left join"), term("right join"), term("full outer join")],
  },
  {
    id: "q053",
    category: "code",
    reference: "Write a Python function that returns the first non-repeating character in a string.",
    critical: [lang("Python"), term("non-repeating character")],
  },
  {
    id: "q054",
    category: "numbers",
    reference: "How would you optimize a database containing 10 million records?",
    critical: [num("10 million", "10,000,000")],
  },
  {
    id: "q055",
    category: "numbers",
    reference: "How do you handle a 99.99 percent availability requirement?",
    critical: [num("99.99 percent", "99.99%")],
  },
  {
    id: "q056",
    category: "numbers",
    reference: "Explain the difference between .NET 6, .NET 7, and .NET 8.",
    spoken: "Explain the difference between dot net 6, dot net 7, and dot net 8.",
    critical: [num(".NET 6"), num(".NET 7"), num(".NET 8")],
  },
  {
    id: "q057",
    category: "numbers",
    reference: "How would you process an amount of 15,999.50?",
    critical: [num("15,999.50", "15,999.5")],
  },
  {
    id: "q058",
    category: "symbols",
    reference: "Can you explain how async and await work in C# .NET?",
    spoken: "Can you explain how async and await work in C sharp dot net?",
    critical: [ident("async"), ident("await"), lang("C#"), fw(".NET")],
  },
  {
    id: "q059",
    category: "concept",
    reference: "What is the difference between asynchronous programming and multiprocessing?",
    critical: [term("asynchronous programming"), term("multiprocessing")],
  },
  {
    id: "q060",
    category: "database",
    reference: "How does database indexing help with query optimization?",
    critical: [term("database indexing"), term("query optimization")],
  },
  {
    id: "q061",
    category: "system_design",
    reference: "When would you use message queues in an event-driven architecture?",
    critical: [term("message queues"), term("event-driven architecture")],
  },
  {
    id: "q062",
    category: "system_design",
    reference: "How do load balancing and caching work together in distributed systems?",
    critical: [term("load balancing"), term("caching"), term("distributed systems")],
  },
  {
    id: "q063",
    category: "framework",
    reference: "What is the difference between .NET MVC and ASP.NET Core?",
    spoken: "What is the difference between dot net MVC and ASP dot net core?",
    critical: [fw(".NET MVC"), fw("ASP.NET Core")],
  },
  {
    id: "q064",
    category: "cloud_devops",
    reference: "Would you deploy this on AWS or Azure, and why?",
    critical: [cloud("AWS"), cloud("Azure")],
  },

  /* ---------------------------------------------------------------------- */
  /* Medium: 16–30 words                                                     */
  /* ---------------------------------------------------------------------- */
  {
    id: "q100",
    category: "framework",
    reference:
      "How would you implement caching in a Django application to improve performance and reduce repeated database queries?",
    critical: [fw("Django"), term("caching"), term("database queries")],
  },
  {
    id: "q101",
    category: "sql",
    reference:
      "Select employee ID, employee name, and department ID from the employees table where salary is greater than 50,000.",
    critical: [
      ident("employee ID"),
      ident("employee name"),
      ident("department ID"),
      ident("employees table"),
      op("greater than", ">"),
      num("50,000"),
    ],
  },
  {
    id: "q102",
    category: "numbers",
    reference:
      "Suppose the API receives 1,500 requests per second. How would you make sure the service stays responsive under that load?",
    critical: [num("1,500"), term("API")],
  },
  {
    id: "q103",
    category: "concept",
    reference:
      "What is the difference between asynchronous programming, multithreading, and multiprocessing in Python, and when would you choose each one?",
    critical: [term("asynchronous programming"), term("multithreading"), term("multiprocessing"), lang("Python")],
  },
  {
    id: "q104",
    category: "database",
    reference:
      "How does database indexing improve query optimization in PostgreSQL, and what are the trade-offs of adding too many indexes?",
    critical: [term("database indexing"), term("query optimization"), db("PostgreSQL", "Postgres"), term("indexes")],
  },
  {
    id: "q105",
    category: "cloud_devops",
    reference:
      "Our service runs on AWS and Azure with Docker and Kubernetes. How would you set up a CI/CD pipeline using Jenkins or GitHub Actions?",
    spoken:
      "Our service runs on AWS and Azure with Docker and Kubernetes. How would you set up a C I C D pipeline using Jenkins or GitHub Actions?",
    critical: [
      cloud("AWS"),
      cloud("Azure"),
      cloud("Docker"),
      cloud("Kubernetes"),
      cloud("CI/CD"),
      cloud("Jenkins"),
      cloud("GitHub Actions"),
    ],
  },
  {
    id: "q106",
    category: "numbers",
    reference:
      "If a server at IP address 192.168.1.10 listens on port 8080, how would you expose it securely through an API Gateway?",
    critical: [num("192.168.1.10"), num("8080"), term("API Gateway")],
  },
  {
    id: "q107",
    category: "code",
    reference:
      "What happens when you compare two objects with triple equals in JavaScript versus double equals?",
    critical: [op("triple equals", "==="), op("double equals", "=="), lang("JavaScript")],
  },
  {
    id: "q108",
    category: "symbols",
    reference:
      "In C#, write a condition that checks whether x is greater than or equal to 10 and y is not equal to 0.",
    spoken:
      "In C sharp, write a condition that checks whether x is greater than or equal to 10 and y is not equal to zero.",
    critical: [
      lang("C#"),
      op("greater than or equal to", ">="),
      op("not equal to", "!=", "not equals"),
      num("10"),
      num("0", "zero"),
    ],
  },
  {
    id: "q109",
    category: "numbers",
    reference:
      "The discount is 12.5 percent on orders above 2,000 dollars placed before January 15, 2025. How would you model that rule?",
    critical: [num("12.5 percent", "12.5%"), num("2,000 dollars", "$2,000"), num("January 15, 2025", "15 January 2025")],
  },
  {
    id: "q110",
    category: "system_design",
    reference:
      "How would you design a message queue based system with an event-driven architecture to process 250,000 events per minute?",
    critical: [term("message queue"), term("event-driven architecture"), num("250,000")],
  },
  {
    id: "q111",
    category: "code",
    reference:
      "What is the time complexity of binary search, and why is it O(log n) rather than O(n)?",
    spoken:
      "What is the time complexity of binary search, and why is it O of log n rather than O of n?",
    critical: [term("binary search"), term("time complexity"), ident("O(log n)", "O of log n"), ident("O(n)", "O of n")],
  },
  {
    id: "q112",
    category: "numbers",
    reference:
      "Explain how a load balancer distributes traffic across 3 servers when one of them has 2.5 times the capacity of the others.",
    critical: [term("load balancer"), num("3 servers"), num("2.5 times")],
  },
  {
    id: "q113",
    category: "database",
    reference:
      "What is the difference between a clustered index and a non-clustered index in SQL Server?",
    critical: [term("clustered index"), term("non-clustered index"), db("SQL Server")],
  },
  {
    id: "q114",
    category: "database",
    reference:
      "How does Redis handle cache eviction, and what is the difference between LRU and LFU policies?",
    critical: [db("Redis"), term("cache eviction"), term("LRU"), term("LFU")],
  },
  {
    id: "q115",
    category: "language",
    reference:
      "In Java 17, what is the difference between a HashMap, a TreeMap, and a ConcurrentHashMap?",
    critical: [num("Java 17"), ident("HashMap"), ident("TreeMap"), ident("ConcurrentHashMap")],
  },
  {
    id: "q116",
    category: "behavioral",
    reference:
      "Between 2019 and 2023 you worked on three projects. Which one had the highest impact, and why?",
    critical: [num("2019"), num("2023"), num("three projects", "3 projects")],
  },
  {
    id: "q117",
    category: "numbers",
    reference:
      "A temperature sensor reports minus 40 degrees. How should the API validate negative numbers like negative 273.15?",
    critical: [num("minus 40", "-40", "negative 40"), num("negative 273.15", "-273.15", "minus 273.15")],
  },
  {
    id: "q118",
    category: "numbers",
    reference:
      "How do you rotate a JWT that expires in 15 minutes when the refresh token lasts 7 days?",
    critical: [term("JWT"), num("15 minutes"), num("7 days"), term("refresh token")],
  },
  {
    id: "q119",
    category: "code",
    reference:
      "Explain what the function get user by ID should return when the user ID is null.",
    critical: [ident("get user by ID", "getUserById"), ident("user ID"), ident("null")],
  },
  {
    id: "q120",
    category: "symbols",
    reference:
      "The column is named employee_id and the table is named order_items. Write the join for me.",
    spoken:
      "The column is named employee underscore I D and the table is named order underscore items. Write the join for me.",
    critical: [ident("employee_id", "employee underscore ID"), ident("order_items", "order underscore items"), term("join")],
  },
  {
    id: "q121",
    category: "sql",
    reference:
      "Write a SQL query to count the orders per customer and return only customers having more than 5 orders in the last 30 days.",
    critical: [lang("SQL"), term("having"), num("5 orders"), num("30 days")],
  },
  {
    id: "q122",
    category: "numbers",
    reference:
      "How would you migrate 2.5 terabytes of data from Oracle to PostgreSQL with less than 5 minutes of downtime?",
    critical: [num("2.5 terabytes"), db("Oracle"), db("PostgreSQL", "Postgres"), num("5 minutes"), op("less than", "<")],
  },
  {
    id: "q123",
    category: "numbers",
    reference:
      "Version 3.11 of Python added better error messages. What else changed between 3.10 and 3.12?",
    critical: [num("3.11"), num("3.10"), num("3.12"), lang("Python")],
  },
  {
    id: "q124",
    category: "system_design",
    reference:
      "Suppose multiple users try to purchase the same product simultaneously in an e-commerce application. How would you prevent overselling and ensure that inventory remains consistent?",
    critical: [term("e-commerce"), term("overselling"), term("inventory")],
  },
  {
    id: "q125",
    category: "code",
    reference:
      "In JavaScript, what does the expression null double question mark default value return, and how is it different from the double pipe operator?",
    critical: [op("double question mark", "??"), op("double pipe", "||"), ident("null"), lang("JavaScript")],
  },
  {
    id: "q126",
    category: "symbols",
    reference:
      "In Python, why do we write if name double equals main, with double underscores around both words?",
    critical: [op("double equals", "=="), op("double underscores", "__", "double underscore"), lang("Python")],
  },
  {
    id: "q127",
    category: "language",
    reference:
      "Go uses goroutines and channels, while Rust uses ownership and borrowing. How does each language prevent a data race?",
    critical: [lang("Go"), term("goroutines"), lang("Rust"), term("ownership"), term("data race")],
  },
  {
    id: "q128",
    category: "sql",
    reference:
      "Select all columns from the products table where the price is less than or equal to 99.95 and the category is not null.",
    spoken:
      "Select all columns from the products table where the price is less than or equal to 99.95 and the category is not null.",
    critical: [ident("products table"), op("less than or equal to", "<="), num("99.95"), ident("not null")],
  },

  /* ---------------------------------------------------------------------- */
  /* Long: 31–50 words                                                       */
  /* ---------------------------------------------------------------------- */
  {
    id: "q200",
    category: "system_design",
    reference:
      "Imagine you are designing a multi-tenant HR management application where multiple organizations share the same infrastructure. How would you isolate tenant data, implement role-based access control, and ensure that one organization cannot access another organization's information?",
    critical: [term("multi-tenant"), term("role-based access control"), term("tenant data")],
  },
  {
    id: "q201",
    category: "sql",
    reference:
      "You have a table called orders with columns order ID, customer ID, order date, and total amount. Write a SQL query that returns the top 5 customers by total spending in 2024, and explain which index you would add to make it fast.",
    critical: [
      ident("orders"),
      ident("order ID"),
      ident("customer ID"),
      ident("order date"),
      ident("total amount"),
      num("top 5"),
      num("2024"),
      lang("SQL"),
    ],
  },
  {
    id: "q202",
    category: "framework",
    reference:
      "Imagine a FastAPI service that calls three downstream APIs. One of them takes 4 seconds on average. How would you use asynchronous programming, timeouts, and a circuit breaker so that the overall response time stays under 500 milliseconds?",
    critical: [
      fw("FastAPI"),
      num("three downstream", "3 downstream"),
      num("4 seconds"),
      term("asynchronous programming"),
      term("circuit breaker"),
      num("500 milliseconds"),
    ],
  },
  {
    id: "q203",
    category: "cloud_devops",
    reference:
      "Walk me through how you would debug a memory leak in a Node.js application running in Docker on Kubernetes, where the pod restarts every 6 hours after memory usage reaches 2 gigabytes.",
    spoken:
      "Walk me through how you would debug a memory leak in a Node JS application running in Docker on Kubernetes, where the pod restarts every 6 hours after memory usage reaches 2 gigabytes.",
    critical: [
      term("memory leak"),
      fw("Node.js", "NodeJS"),
      cloud("Docker"),
      cloud("Kubernetes"),
      num("6 hours"),
      num("2 gigabytes"),
    ],
  },
  {
    id: "q204",
    category: "system_design",
    reference:
      "Your team maintains a monolithic architecture written in Java, and leadership wants to move to microservices. What would you migrate first, how would you handle shared database tables, and how would you keep deployments safe during the transition?",
    critical: [term("monolithic architecture"), lang("Java"), term("microservices"), term("database tables")],
  },
  {
    id: "q205",
    category: "symbols",
    reference:
      "In C++, what is the difference between a pointer and a reference, when would you use a unique pointer versus a shared pointer, and how does that compare with garbage collection in Java or C#?",
    spoken:
      "In C plus plus, what is the difference between a pointer and a reference, when would you use a unique pointer versus a shared pointer, and how does that compare with garbage collection in Java or C sharp?",
    critical: [
      lang("C++"),
      term("pointer"),
      term("reference"),
      ident("unique pointer", "unique_ptr"),
      ident("shared pointer", "shared_ptr"),
      term("garbage collection"),
      lang("Java"),
      lang("C#"),
    ],
  },
  {
    id: "q206",
    category: "system_design",
    reference:
      "Explain how you would implement rate limiting for a public API that allows 100 requests per minute per user, including where you would store the counters and what you would return when the limit is exceeded.",
    critical: [term("rate limiting"), num("100 requests"), term("API")],
  },
  {
    id: "q207",
    category: "behavioral",
    reference:
      "Tell me about a time when you disagreed with a senior engineer about a technical decision. What was the situation, how did you handle the conversation, and what was the final outcome for the project?",
    critical: [],
  },
  {
    id: "q208",
    category: "database",
    reference:
      "We store user sessions in Redis with a time to live of 30 minutes. During a deployment, about 5 percent of users were logged out. What could cause that, and how would you investigate it step by step?",
    critical: [db("Redis"), term("time to live", "TTL"), num("30 minutes"), num("5 percent", "5%")],
  },
  {
    id: "q209",
    category: "database",
    reference:
      "Describe the difference between optimistic locking and pessimistic locking in SQL Server, and tell me which one you would choose for a banking system that processes 20,000 transactions per second, and why.",
    critical: [term("optimistic locking"), term("pessimistic locking"), db("SQL Server"), num("20,000")],
  },
  {
    id: "q210",
    category: "language",
    reference:
      "In Python, explain how the global interpreter lock affects multithreading, why multiprocessing avoids that limitation, and when you would pick asyncio instead of either one for a service that mostly waits on network calls.",
    critical: [
      lang("Python"),
      term("global interpreter lock", "GIL"),
      term("multithreading"),
      term("multiprocessing"),
      ident("asyncio"),
    ],
  },
  {
    id: "q211",
    category: "framework",
    reference:
      "You are reviewing a React component written in TypeScript that re-renders 60 times per second. Which hooks would you check first, how would you confirm the cause, and what would you change to bring it down?",
    critical: [fw("React"), lang("TypeScript"), num("60 times"), term("hooks")],
  },

  /* ---------------------------------------------------------------------- */
  /* Very long: 51–75 words                                                  */
  /* ---------------------------------------------------------------------- */
  {
    id: "q300",
    category: "system_design",
    reference:
      "You are building a notification service for a mobile application with 20 million users. Notifications are triggered by events from several microservices and must be delivered through push, email, and SMS. Some notifications are time sensitive, while others can be batched. Explain how you would design the message queues, the retry strategy, deduplication, and rate limiting so that no user receives the same notification twice.",
    critical: [
      num("20 million", "20,000,000"),
      term("microservices"),
      term("SMS"),
      term("message queues"),
      term("retry strategy"),
      term("deduplication"),
      term("rate limiting"),
    ],
  },
  {
    id: "q301",
    category: "framework",
    reference:
      "Consider a reporting dashboard built with React and TypeScript that loads slowly. The main page makes 14 API calls, renders a table with 5,000 rows, and recalculates totals on every keystroke. Walk me through how you would measure the problem, which changes you would make on the front end, and what you would ask the back end team to change in the API.",
    critical: [fw("React"), lang("TypeScript"), num("14 API calls"), num("5,000 rows"), term("front end"), term("back end")],
  },
  {
    id: "q302",
    category: "sql",
    reference:
      "We have an employees table with employee ID, name, department ID, salary, and hire date, and a departments table with department ID and department name. Write a query using PostgreSQL that returns, for each department, the employee with the highest salary, the average salary of that department, and the number of employees hired after January 1, 2020. Then explain how a window function changes the solution.",
    critical: [
      ident("employees table"),
      ident("employee ID"),
      ident("department ID"),
      ident("hire date"),
      ident("departments table"),
      db("PostgreSQL", "Postgres"),
      term("highest salary"),
      term("average salary"),
      num("January 1, 2020", "1 January 2020"),
      term("window function"),
    ],
  },
  {
    id: "q303",
    category: "cloud_devops",
    reference:
      "Our deployment pipeline uses Jenkins to build Docker images, Terraform to provision infrastructure on AWS, and Kubernetes for orchestration. Last week a release caused 40 minutes of downtime because a database migration ran before the new code was ready. How would you redesign the pipeline with GitHub Actions, add automated rollback, and make sure schema changes stay backward compatible?",
    critical: [
      cloud("Jenkins"),
      cloud("Docker"),
      cloud("Terraform"),
      cloud("AWS"),
      cloud("Kubernetes"),
      num("40 minutes"),
      term("database migration"),
      cloud("GitHub Actions"),
      term("rollback"),
      term("backward compatible"),
    ],
  },
  {
    id: "q304",
    category: "framework",
    reference:
      "In an ASP.NET Core application, we use dependency injection with scoped, transient, and singleton lifetimes. A background service is throwing an exception because it consumes a scoped database context. Explain why that happens, how you would fix it, and how async and await interact with the thread pool when the service processes 300 messages per second.",
    spoken:
      "In an ASP dot net core application, we use dependency injection with scoped, transient, and singleton lifetimes. A background service is throwing an exception because it consumes a scoped database context. Explain why that happens, how you would fix it, and how async and await interact with the thread pool when the service processes 300 messages per second.",
    critical: [
      fw("ASP.NET Core"),
      term("dependency injection"),
      ident("scoped"),
      ident("transient"),
      ident("singleton"),
      ident("async"),
      ident("await"),
      term("thread pool"),
      num("300 messages"),
    ],
  },
  {
    id: "q305",
    category: "behavioral",
    reference:
      "Tell me about the most complex project you have worked on in the last two years. I would like to understand the business problem, the architecture you chose, your personal contribution compared with the rest of the team, one decision you would change if you started again, and how you measured whether the project was successful.",
    critical: [num("two years", "2 years")],
  },
  {
    id: "q306",
    category: "concept",
    reference:
      "Two threads each hold one lock and wait for the other, so the program stops making progress. Explain the four conditions that must hold for a deadlock, how that differs from a race condition and from starvation, and describe two techniques you have used to detect or prevent deadlocks in a multithreading environment with shared memory.",
    critical: [
      term("deadlock"),
      term("race condition"),
      term("starvation"),
      term("multithreading"),
      num("four conditions", "4 conditions"),
      num("two techniques", "2 techniques"),
    ],
  },

  /* ---------------------------------------------------------------------- */
  /* Extended: 76–100 words                                                  */
  /* ---------------------------------------------------------------------- */
  {
    id: "q400",
    category: "system_design",
    reference:
      "Consider an e-commerce application built using Python and Django. Multiple customers can purchase products simultaneously, and each product has limited inventory. The application currently checks product availability before creating an order, but during high traffic, multiple requests can read the same stock quantity and successfully create orders. Explain how you would redesign the order creation workflow using database transactions, row-level locking, idempotency, and inventory reservation to prevent overselling while maintaining performance and reliability.",
    critical: [
      term("e-commerce"),
      lang("Python"),
      fw("Django"),
      term("database transactions"),
      term("row-level locking"),
      term("idempotency"),
      term("inventory reservation"),
      term("overselling"),
    ],
  },
  {
    id: "q401",
    category: "system_design",
    reference:
      "Design a URL shortening service similar to Bitly. The system should create a short link in under 100 milliseconds, redirect about 50,000 requests per second, and keep every link available for at least 5 years. Walk me through the API endpoints, how you would generate unique short codes without collisions, which database you would choose between PostgreSQL, MongoDB, and Redis, how you would use caching and horizontal scaling, and what happens when one data center becomes unavailable during peak traffic.",
    critical: [
      term("URL shortening"),
      num("100 milliseconds"),
      num("50,000"),
      num("5 years"),
      term("API endpoints"),
      db("PostgreSQL", "Postgres"),
      db("MongoDB"),
      db("Redis"),
      term("caching"),
      term("horizontal scaling"),
    ],
  },
  {
    id: "q402",
    category: "system_design",
    reference:
      "A payment service receives the same request twice because the mobile client retried after a timeout of 30 seconds. The first request had already charged the customer 2,499 rupees, and the second request charged the same amount again. Explain how you would use an idempotency key, database transactions, and a unique constraint to guarantee that a customer is charged exactly once, how long you would store the keys, and how you would test the behavior when two identical requests arrive within 5 milliseconds of each other.",
    critical: [
      num("30 seconds"),
      num("2,499 rupees"),
      term("idempotency key"),
      term("database transactions"),
      term("unique constraint"),
      num("5 milliseconds"),
    ],
  },
  {
    id: "q403",
    category: "cloud_devops",
    reference:
      "We run a data pipeline on AWS that reads about 3 terabytes of logs every night from 12 microservices, transforms them with Python, and loads them into PostgreSQL before 6 AM. Recently the job started finishing after 9 AM because one stage processes records one at a time. Describe how you would profile the pipeline, where you would introduce multiprocessing or message queues, how you would keep the load step idempotent when a worker fails halfway, and which metrics you would add to detect the slowdown earlier.",
    critical: [
      cloud("AWS"),
      num("3 terabytes"),
      num("12 microservices"),
      lang("Python"),
      db("PostgreSQL", "Postgres"),
      num("6 AM"),
      num("9 AM"),
      term("multiprocessing"),
      term("message queues"),
      term("idempotent"),
    ],
  },
  {
    id: "q404",
    category: "framework",
    reference:
      "You join a team that maintains a large .NET application written in C#. The API is built with ASP.NET Core, the data layer uses SQL Server, and the front end is an Angular application. Users report that the orders page takes 8 seconds to load. Explain how you would find out whether the delay comes from the database, the API, or the browser, which tools you would use in each layer, how async and await could help, and what you would change first to reach a target of 2 seconds.",
    spoken:
      "You join a team that maintains a large dot net application written in C sharp. The API is built with ASP dot net core, the data layer uses SQL Server, and the front end is an Angular application. Users report that the orders page takes 8 seconds to load. Explain how you would find out whether the delay comes from the database, the API, or the browser, which tools you would use in each layer, how async and await could help, and what you would change first to reach a target of 2 seconds.",
    critical: [
      fw(".NET"),
      lang("C#"),
      fw("ASP.NET Core"),
      db("SQL Server"),
      fw("Angular"),
      num("8 seconds"),
      ident("async"),
      ident("await"),
      num("2 seconds"),
    ],
  },
  {
    id: "q405",
    category: "sql",
    reference:
      "Suppose we have three tables. The customers table has customer ID, name, and country. The orders table has order ID, customer ID, order date, and status. The order items table has order ID, product ID, quantity, and unit price. Write a query for MySQL that lists each country with its total revenue for 2023, counts only orders whose status is completed, and returns just the countries where revenue is greater than 100,000. After that, tell me how the query changes if we also need the top 3 products per country.",
    critical: [
      ident("customers table"),
      ident("customer ID"),
      ident("orders table"),
      ident("order ID"),
      ident("order date"),
      ident("order items table"),
      ident("product ID"),
      ident("unit price"),
      db("MySQL"),
      num("2023"),
      op("greater than", ">"),
      num("100,000"),
      num("top 3"),
    ],
  },
];

/**
 * English questions with the occasional Hindi word, as Indian interviewers
 * often speak. Spoken only by the Indian voices. Hindi words are written in
 * Latin script; their spelling is not standard, so word error rate on this set
 * is indicative only — the critical tokens are the English technical content.
 */
export const HINGLISH_QUESTIONS: BenchQuestion[] = [
  {
    id: "h001",
    category: "language",
    reference: "Accha, so tell me, what is the difference between a list and a tuple in Python?",
    critical: [term("list"), term("tuple"), lang("Python")],
  },
  {
    id: "h002",
    category: "database",
    reference: "Theek hai, now explain how indexing works in MySQL.",
    critical: [term("indexing"), db("MySQL")],
  },
  {
    id: "h003",
    category: "numbers",
    reference: "Matlab, how would you handle 10,000 requests per second?",
    critical: [num("10,000")],
  },
  {
    id: "h004",
    category: "database",
    reference: "Haan, that makes sense. Aur what about caching in Redis?",
    critical: [term("caching"), db("Redis")],
  },
  {
    id: "h005",
    category: "concept",
    reference: "Chalo, next question. What is dependency injection in Java?",
    critical: [term("dependency injection"), lang("Java")],
  },
  {
    id: "h006",
    category: "system_design",
    reference: "Dekho, we have 5 million users. Toh how will you scale the database?",
    critical: [num("5 million", "5,000,000"), term("database")],
  },
];

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function lengthBucket(words: number): LengthBucket {
  if (words <= 5) return "very_short";
  if (words <= 15) return "short";
  if (words <= 30) return "medium";
  if (words <= 50) return "long";
  if (words <= 75) return "very_long";
  return "extended";
}

export const LENGTH_BUCKET_LABEL: Record<LengthBucket, string> = {
  very_short: "Very short (1–5)",
  short: "Short (6–15)",
  medium: "Medium (16–30)",
  long: "Long (31–50)",
  very_long: "Very long (51–75)",
  extended: "Extended (76–100)",
};

export function questionById(id: string): BenchQuestion | undefined {
  return QUESTIONS.find((question) => question.id === id);
}

/** True when the written reference contains a programming symbol or special character. */
export function hasSpecialCharacters(question: BenchQuestion): boolean {
  return (
    /[#+_=<>|&*\\/]|\.NET|\.js\b|O\(/.test(question.reference) ||
    question.critical.some((item) => item.kind === "operator")
  );
}

export function hasNumbers(question: BenchQuestion): boolean {
  return /\d/.test(question.reference) || question.critical.some((item) => item.kind === "number");
}
