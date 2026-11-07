import mysql from "mysql2/promise";

let pool: mysql.Pool | undefined;

export function getDb() {
  if (pool) return pool;
  const required = ["SLICZ_DB_HOST", "SLICZ_DB_NAME", "SLICZ_DB_USER", "SLICZ_DB_PASSWORD"] as const;
  for (const key of required) if (!process.env[key]) throw new Error(`Missing server environment variable: ${key}`);
  pool = mysql.createPool({
    host: process.env.SLICZ_DB_HOST,
    port: Number(process.env.SLICZ_DB_PORT || 3306),
    database: process.env.SLICZ_DB_NAME,
    user: process.env.SLICZ_DB_USER,
    password: process.env.SLICZ_DB_PASSWORD,
    charset: "utf8mb4",
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 20,
    enableKeepAlive: true,
    timezone: "Z",
  });
  return pool;
}
