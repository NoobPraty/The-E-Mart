import pkg from "pg";
import dotenv from "dotenv";

dotenv.config();
const { Pool } = pkg;

// Create a connection pool using the Supabase connection string
const pool = new Pool({
  connectionString: process.env.SUPABASE_DB_URL,
  ssl: {
    rejectUnauthorized: false, // required for Supabase SSL
  },
});

// Test the connection
pool.connect()
  .then(client => {
    console.log("✅ Connected to Supabase PostgreSQL successfully!");
    client.release();
  })
  .catch(err => {
    console.error("❌ Database connection error:", err.stack);
  });

export default pool;
