// server/index.js
/*import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./db.js";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());
app.use("/images", express.static(path.join(__dirname, "images")));

// Helper
const sendServerError = (res, err, msg = "Server error") => {
  console.error(msg, err);
  return res.status(500).json({ error: msg });
};

// Status
app.get("/", (req, res) => res.send("🚀 Megamart Backend Running!"));

// ---------------- PRODUCTS ----------------
app.get("/products", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM products ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err);
  }
});

// ---------------- CART ----------------

// FETCH CART
app.get("/cart/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const q = await pool.query(
      `SELECT 
        c.id AS cart_id,
        c.quantity,
        c.product_id,
        c.wholesale_price,
        c.wholesaler_id,
        p.name,
        p.price,
        p.stock,
        p.image
      FROM cart c
      JOIN products p ON p.id = c.product_id
      WHERE c.user_id = $1`,
      [userId]
    );

    const formatted = q.rows.map((item) => ({
      cart_id: item.cart_id,
      product_id: item.product_id,
      name: item.name,
      image: item.image,
      quantity: item.quantity,
      price: item.wholesale_price ? Number(item.wholesale_price) : Number(item.price),
      retail_price: Number(item.price),
      wholesale_price: item.wholesale_price,
      wholesaler_id: item.wholesaler_id,
      stock: item.stock,
    }));

    res.json(formatted);
  } catch (err) {
    sendServerError(res, err);
  }
});

// UPDATE CART
app.post("/cart", async (req, res) => {
  const { user_id, product_id, quantity, wholesale_price, wholesaler_id } = req.body;

  if (!user_id || !product_id)
    return res.status(400).json({ error: "Missing fields" });

  try {
    const productCheck = await pool.query(
      "SELECT stock FROM products WHERE id = $1",
      [product_id]
    );

    if (productCheck.rows.length === 0)
      return res.status(404).json({ error: "Product not found" });

    const stock = productCheck.rows[0].stock;

    const existing = await pool.query(
      "SELECT * FROM cart WHERE user_id=$1 AND product_id=$2",
      [user_id, product_id]
    );

    const qtyToApply = Number(quantity);

    if (existing.rows.length === 0) {
      if (qtyToApply > stock)
        return res.status(400).json({ error: "Not enough stock" });

      await pool.query(
        `INSERT INTO cart (user_id, product_id, quantity, wholesale_price, wholesaler_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [user_id, product_id, qtyToApply, wholesale_price || null, wholesaler_id || null]
      );
    } else {
      let newQuantity = existing.rows[0].quantity + qtyToApply;

      if (newQuantity <= 0) {
        await pool.query(
          "DELETE FROM cart WHERE user_id=$1 AND product_id=$2",
          [user_id, product_id]
        );
        return res.json({ message: "Removed" });
      }

      if (newQuantity > stock)
        return res.status(400).json({ error: "Not enough stock" });

      await pool.query(
        `UPDATE cart SET quantity=$1, wholesale_price=$2, wholesaler_id=$3
         WHERE user_id=$4 AND product_id=$5`,
        [newQuantity, wholesale_price || null, wholesaler_id || null, user_id, product_id]
      );
    }

    res.json({ message: "Cart updated" });
  } catch (err) {
    sendServerError(res, err);
  }
});

// DELETE FROM CART
app.delete("/cart/:id", async (req, res) => {
  try {
    await pool.query("DELETE FROM cart WHERE id=$1", [req.params.id]);
    res.json({ message: "Deleted" });
  } catch (err) {
    sendServerError(res, err);
  }
});

// ---------------- CHECKOUT ----------------
app.post("/checkout", async (req, res) => {
  const { user_id, address, payment_method } = req.body;

  if (!user_id || !payment_method)
    return res.status(400).json({ error: "Missing fields" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const cartQ = await client.query(
      `SELECT 
        c.product_id, c.quantity, c.wholesale_price, c.wholesaler_id,
        p.name, p.price, p.stock
       FROM cart c
       JOIN products p ON p.id = c.product_id
       WHERE c.user_id=$1`,
      [user_id]
    );

    const cartItems = cartQ.rows;

    if (cartItems.length === 0)
      return res.status(400).json({ error: "Cart empty" });

    // Validate stock
    for (const item of cartItems) {
      if (item.quantity > item.stock) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: `Insufficient stock for ${item.name}`,
        });
      }
    }

    const total = cartItems.reduce((sum, item) => {
      const price = item.wholesale_price || item.price;
      return sum + price * item.quantity;
    }, 0);

    // Create order
    const order = await client.query(
      `INSERT INTO orders (user_id, total, address, payment_method)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [user_id, total, address || "", payment_method]
    );

    const orderId = order.rows[0].id;

    // Insert order items & decrease stock
    for (const item of cartItems) {
      const priceUsed = item.wholesale_price || item.price;

      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price)
         VALUES ($1,$2,$3,$4)`,
        [orderId, item.product_id, item.quantity, priceUsed]
      );

      await client.query(
        `UPDATE products SET stock = stock - $1 WHERE id=$2`,
        [item.quantity, item.product_id]
      );
    }

    // Clear cart
    await client.query("DELETE FROM cart WHERE user_id=$1", [user_id]);

    await client.query("COMMIT");
    res.json({ success: true, order_id: orderId });
  } catch (err) {
    await client.query("ROLLBACK");
    sendServerError(res, err, "Checkout failed");
  } finally {
    client.release();
  }
});

// Start
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on ${PORT}`));*/

// server/index.js
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./db.js"; // your Postgres pool file (Supabase connection string)
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { google } from "googleapis";

dotenv.config();

// __filename / __dirname for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());
app.use("/images", express.static(path.join(__dirname, "images")));

// ---------------- Helpers ----------------
const sendServerError = (res, err, msg = "Server error") => {
  console.error(msg, err);
  return res.status(500).json({ error: msg });
};

const parseBool = (v) => {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") return v.toLowerCase() === "true";
  return false;
};

// ---------------- Google Calendar Integration ----------------
// Load Google service account credentials (optional)
let googleCredentials = null;
try {
  const credPath = path.join(__dirname, "google-calendar-service", "service-account.json");
  if (fs.existsSync(credPath)) {
    googleCredentials = JSON.parse(fs.readFileSync(credPath, "utf8"));
    console.log("📁 Google Service Account Loaded");
  } else {
    console.warn("⚠ Google Service Account JSON not found at", credPath);
  }
} catch (err) {
  console.error("⚠ Failed to load Google Service Account JSON", err);
}

const SCOPES = ["https://www.googleapis.com/auth/calendar"];

function getGoogleClient() {
  if (!googleCredentials) return null;
  return new google.auth.JWT(
    googleCredentials.client_email,
    null,
    googleCredentials.private_key,
    SCOPES
  );
}

// ---------------- Status ----------------
app.get("/", (req, res) => res.send("🚀 Megamart Backend is Running!"));

// ---------------- Products / Search ----------------
app.get("/products", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM products ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching products");
  }
});

app.get("/products/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("SELECT * FROM products WHERE id=$1", [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err) {
    sendServerError(res, err, "Error fetching product");
  }
});

app.get("/search", async (req, res) => {
  try {
    const q = (req.query.q || "").toLowerCase();
    if (!q.trim()) return res.json([]);
    const result = await pool.query(
      `SELECT * FROM products
       WHERE LOWER(name) LIKE $1 OR LOWER(category) LIKE $1
       ORDER BY name ASC`,
      [`%${q}%`]
    );
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Search error");
  }
});

// ---------------- Stores (Module 3) ----------------
app.get("/stores", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM retailers ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching stores");
  }
});

app.get("/stores/search", async (req, res) => {
  try {
    const location = (req.query.location || "").trim().toLowerCase();
    if (!location) return res.json([]);
    const result = await pool.query(
      `SELECT * FROM retailers
       WHERE LOWER(location) LIKE $1 OR LOWER(name) LIKE $1
       ORDER BY name ASC`,
      [`%${location}%`]
    );
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Store search error");
  }
});

// ---------------- Cart endpoints ----------------
// Frontend (Supabase auth) uses UUID user_id (text). We pass values as-is.

app.get("/cart/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT 
          c.id AS cart_id,
          c.quantity,
          c.wholesale_price,
          c.wholesaler_id,
          p.id AS product_id,
          p.name,
          p.price,
          p.image,
          p.stock
       FROM cart c
       JOIN products p ON c.product_id = p.id
       WHERE c.user_id = $1`,
      [userId]
    );

    // Format response similar to earlier version
    const formatted = result.rows.map((item) => ({
      cart_id: item.cart_id,
      product_id: item.product_id,
      name: item.name,
      image: item.image,
      quantity: item.quantity,
      price: item.wholesale_price ? Number(item.wholesale_price) : Number(item.price),
      retail_price: Number(item.price),
      wholesale_price: item.wholesale_price,
      wholesaler_id: item.wholesaler_id,
      stock: item.stock,
    }));

    res.json(formatted);
  } catch (err) {
    sendServerError(res, err, "Error fetching user's cart");
  }
});

app.post("/cart", async (req, res) => {
  const { user_id, product_id, quantity, wholesale_price, wholesaler_id } = req.body;
  if (!user_id || !product_id) return res.status(400).json({ error: "Missing fields" });

  try {
    // product existence + stock
    const productCheck = await pool.query("SELECT stock FROM products WHERE id = $1", [product_id]);
    if (productCheck.rows.length === 0) return res.status(404).json({ error: "Product not found" });

    const stock = Number(productCheck.rows[0].stock || 0);
    const existing = await pool.query("SELECT * FROM cart WHERE user_id=$1 AND product_id=$2", [user_id, product_id]);

    const qtyToApply = Number(quantity) || 1;
    let newQuantity = qtyToApply;

    if (existing.rows.length > 0) {
      newQuantity = Number(existing.rows[0].quantity) + qtyToApply;

      if (newQuantity <= 0) {
        await pool.query("DELETE FROM cart WHERE user_id=$1 AND product_id=$2", [user_id, product_id]);
        return res.json({ message: "Item removed from cart" });
      }

      if (newQuantity > stock) return res.status(400).json({ error: "Not enough stock available" });

      await pool.query(
        `UPDATE cart SET quantity = $1, wholesale_price = $2, wholesaler_id = $3
         WHERE user_id = $4 AND product_id = $5`,
        [newQuantity, wholesale_price || null, wholesaler_id || null, user_id, product_id]
      );
    } else {
      if (qtyToApply > stock) return res.status(400).json({ error: "Not enough stock available" });

      await pool.query(
        `INSERT INTO cart (user_id, product_id, quantity, wholesale_price, wholesaler_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [user_id, product_id, qtyToApply, wholesale_price || null, wholesaler_id || null]
      );
    }

    res.json({ message: "Cart updated successfully" });
  } catch (err) {
    sendServerError(res, err, "Error updating cart");
  }
});

app.delete("/cart/:id", async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query("DELETE FROM cart WHERE id = $1", [id]);
    res.json({ message: "Item removed from cart" });
  } catch (err) {
    sendServerError(res, err, "Error deleting item");
  }
});

// Admin route to get all cart rows (optional)
app.get("/cart", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM cart");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching cart");
  }
});

// ---------------- Orders / Checkout (Module 4) ----------------
// Checkout: creates order, order_items, updates stock, clears cart and creates initial tracking row.
// user_id is UUID (text). Offline/online handling integrated.

app.post("/checkout", async (req, res) => {
  const { user_id, address, payment_method } = req.body;
  if (!user_id || !payment_method) return res.status(400).json({ error: "Missing fields" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1) fetch cart items + product info
    const cartQ = await client.query(
      `SELECT c.product_id, c.quantity, c.wholesale_price, c.wholesaler_id, p.name, p.price, p.stock
       FROM cart c JOIN products p ON c.product_id = p.id
       WHERE c.user_id = $1`,
      [user_id]
    );
    const cartItems = cartQ.rows;
    if (cartItems.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cart is empty" });
    }

    // 2) stock checks
    for (const item of cartItems) {
      if (item.quantity > item.stock) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `Insufficient stock for ${item.name}. Available: ${item.stock}` });
      }
    }

    // 3) compute total
    const total = cartItems.reduce((s, item) => {
      const price = item.wholesale_price || item.price;
      return s + parseFloat(price) * item.quantity;
    }, 0);

    // 4) insert order (status: placed for COD, pending_payment for card/upi)
    const status = payment_method === "cod" ? "placed" : "pending_payment";
    const orderRes = await client.query(
      `INSERT INTO orders (user_id, total, address, payment_method, status, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id, created_at, status`,
      [user_id, total, address || "", payment_method, status]
    );
    const orderId = orderRes.rows[0].id;

    // 5) insert order_items and reduce stock
    for (const item of cartItems) {
      const priceUsed = item.wholesale_price || item.price;

      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [orderId, item.product_id, item.quantity, priceUsed]
      );

      await client.query(`UPDATE products SET stock = stock - $1 WHERE id = $2`, [item.quantity, item.product_id]);
    }

    // 6) initial tracking
    await client.query(
      `INSERT INTO order_tracking (order_id, status, message, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [orderId, "placed", "Order created"]
    );

    // 7) clear cart
    await client.query("DELETE FROM cart WHERE user_id = $1", [user_id]);

    await client.query("COMMIT");

    res.json({ success: true, message: "Order placed successfully", order_id: orderId, total });
  } catch (err) {
    await client.query("ROLLBACK");
    sendServerError(res, err, "Checkout failed");
  } finally {
    client.release();
  }
});

// Get all orders (admin)
app.get("/orders", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM orders ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching orders");
  }
});

// Get all orders for a user
app.get("/orders/user/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const ordersRes = await pool.query(
      `SELECT id, total, status, payment_method, created_at
       FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    res.json(ordersRes.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching user's orders");
  }
});

// Get single order (with items + tracking)
app.get("/orders/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const orderRes = await pool.query("SELECT * FROM orders WHERE id = $1", [id]);
    if (orderRes.rows.length === 0) return res.status(404).json({ error: "Order not found" });
    const order = orderRes.rows[0];

    const itemsRes = await pool.query(
      `SELECT oi.*, p.name as product_name, p.image as product_image
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = $1`,
      [id]
    );

    const trackingRes = await pool.query(
      `SELECT * FROM order_tracking WHERE order_id = $1 ORDER BY created_at ASC`,
      [id]
    );

    res.json({ order, items: itemsRes.rows, tracking: trackingRes.rows });
  } catch (err) {
    sendServerError(res, err, "Error fetching order");
  }
});

// Update order status + insert into order_tracking (Module 5 addition)
app.put("/order/status", async (req, res) => {
  const { order_id, status, message } = req.body;
  if (!order_id || !status) return res.status(400).json({ error: "Missing fields" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, [status, order_id]);

    await client.query(
      `INSERT INTO order_tracking (order_id, status, message, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [order_id, status, message || ""]
    );

    await client.query("COMMIT");
    res.json({ success: true, message: `Order ${order_id} updated to ${status}` });
  } catch (err) {
    await client.query("ROLLBACK");
    sendServerError(res, err, "Order status update error");
  } finally {
    client.release();
  }
});

// Get order tracking timeline
app.get("/order/tracking/:orderId", async (req, res) => {
  const { orderId } = req.params;
  try {
    const result = await pool.query(`SELECT * FROM order_tracking WHERE order_id = $1 ORDER BY created_at ASC`, [orderId]);
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Tracking fetch error");
  }
});

// ---------------- Offline orders & scheduling (Module 4) ----------------
// Create offline order (scheduled booking)
app.post("/orders/offline", async (req, res) => {
  const { user_id, address, scheduled_at, payment_method, note, items } = req.body;
  if (!user_id || !scheduled_at || !items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Missing fields (user_id, scheduled_at, items)" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const offRes = await client.query(
      `INSERT INTO offline_orders (user_id, address, scheduled_at, payment_method, note, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id`,
      [user_id, address || "", scheduled_at, payment_method || "cod", note || "", "scheduled"]
    );
    const offlineId = offRes.rows[0].id;

    for (const it of items) {
      await client.query(
        `INSERT INTO offline_order_items (offline_order_id, product_id, quantity)
         VALUES ($1, $2, $3)`,
        [offlineId, it.product_id, it.quantity || 1]
      );
    }

    // Insert notification reminder for scheduled time
    await client.query(
      `INSERT INTO notifications (user_id, offline_order_id, type, message, notify_at, sent, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [
        user_id,
        offlineId,
        "offline_reminder",
        `Your scheduled order #${offlineId} is coming up at ${scheduled_at}`,
        scheduled_at,
        false,
      ]
    );

    await client.query("COMMIT");
    res.json({ success: true, offline_order_id: offlineId });
  } catch (err) {
    await client.query("ROLLBACK");
    sendServerError(res, err, "Offline order creation failed");
  } finally {
    client.release();
  }
});

// Admin: list offline orders (simple)
app.get("/offline-orders", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM offline_orders ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Failed to load offline orders");
  }
});

// Convert offline order to real order (admin action)
app.post("/orders/offline/convert", async (req, res) => {
  const { offline_order_id, user_id } = req.body;
  if (!offline_order_id || !user_id) return res.status(400).json({ error: "Missing fields" });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // fetch offline order items
    const itemsRes = await client.query("SELECT product_id, quantity FROM offline_order_items WHERE offline_order_id = $1", [offline_order_id]);
    const items = itemsRes.rows;

    if (items.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "No items in offline order" });
    }

    // compute total from product current prices and check stock
    let total = 0;
    for (const it of items) {
      const pRes = await client.query("SELECT price, stock, name FROM products WHERE id = $1", [it.product_id]);
      if (pRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: `Product ${it.product_id} not found` });
      }
      const p = pRes.rows[0];
      if (it.quantity > p.stock) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `Insufficient stock for ${p.name}` });
      }
      total += parseFloat(p.price) * it.quantity;
    }

    // create order
    const orderRes = await client.query(
      `INSERT INTO orders (user_id, total, address, payment_method, status, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING id`,
      [user_id, total, "", "cod", "placed"]
    );
    const newOrderId = orderRes.rows[0].id;

    // insert order_items and deduct stock
    for (const it of items) {
      const pRes = await client.query("SELECT price, stock FROM products WHERE id = $1", [it.product_id]);
      const p = pRes.rows[0];

      await client.query(
        `INSERT INTO order_items (order_id, product_id, quantity, price)
         VALUES ($1, $2, $3, $4)`,
        [newOrderId, it.product_id, it.quantity, p.price]
      );

      await client.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [it.quantity, it.product_id]);
    }

    // mark offline order converted
    await client.query("UPDATE offline_orders SET status = $1, updated_at = NOW() WHERE id = $2", ["converted", offline_order_id]);

    // add tracking entry
    await client.query("INSERT INTO order_tracking (order_id, status, message, created_at) VALUES ($1,$2,$3,NOW())", [newOrderId, "placed", "Converted from offline order"]);

    await client.query("COMMIT");
    res.json({ success: true, new_order_id: newOrderId });
  } catch (err) {
    await client.query("ROLLBACK");
    sendServerError(res, err, "Offline order conversion failed");
  } finally {
    client.release();
  }
});

// ---------------- Feedback (Module 5) ----------------
app.post("/feedback", async (req, res) => {
  const { product_id, user_id, rating, title, comment } = req.body;
  if (!product_id || !user_id || rating == null) return res.status(400).json({ error: "Missing fields" });

  try {
    await pool.query(
      `INSERT INTO feedback (product_id, user_id, rating, title, comment, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [product_id, user_id, rating, title || "", comment || ""]
    );

    // recalc aggregates
    const agg = await pool.query(`SELECT COUNT(*)::int AS count, AVG(rating)::numeric AS avg FROM feedback WHERE product_id = $1`, [product_id]);
    const count = agg.rows[0].count || 0;
    const avg = agg.rows[0].avg || 0;

    await pool.query("UPDATE products SET avg_rating = $1, rating_count = $2 WHERE id = $3", [avg, count, product_id]);

    res.json({ success: true, message: "Feedback submitted" });
  } catch (err) {
    sendServerError(res, err, "Failed to submit feedback");
  }
});

app.get("/feedback/:product_id", async (req, res) => {
  const { product_id } = req.params;
  try {
    const result = await pool.query(`SELECT * FROM feedback WHERE product_id = $1 ORDER BY created_at DESC`, [product_id]);
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching feedback");
  }
});

// ---------------- Notifications (simple) ----------------
// returns upcoming (not-sent) notifications
app.get("/notifications/:userId", async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await pool.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY notify_at ASC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    sendServerError(res, err, "Error fetching notifications");
  }
});

// mark notification as sent (simple endpoint)
app.post("/notifications/mark-sent", async (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: "Missing id" });
  try {
    await pool.query("UPDATE notifications SET sent = true WHERE id = $1", [id]);
    res.json({ success: true });
  } catch (err) {
    sendServerError(res, err, "Failed to mark notification");
  }
});

// ---------------- Payment Confirmation (Frontend calls AFTER mock payment success) ----------------
app.post("/orders/:id/confirm-payment", async (req, res) => {
  const { id } = req.params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Get current status (idempotent behavior)
    const orderRes = await client.query("SELECT status FROM orders WHERE id = $1", [id]);
    if (orderRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Order not found" });
    }

    const currentStatus = orderRes.rows[0].status;

    // If already confirmed or beyond, do nothing
    if (currentStatus === "confirmed" || currentStatus === "paid") {
      await client.query("ROLLBACK");
      return res.json({ success: true, message: "Order already confirmed" });
    }

    // Update status → confirmed
    await client.query(
      `UPDATE orders SET status = $1, updated_at = NOW()
       WHERE id = $2`,
      ["confirmed", id]
    );

    // Add tracking entry
    await client.query(
      `INSERT INTO order_tracking (order_id, status, message, created_at)
       VALUES ($1, $2, $3, NOW())`,
      [id, "confirmed", "Payment successful"]
    );

    await client.query("COMMIT");

    res.json({ success: true, message: "Payment confirmed & order updated" });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Payment confirm error:", err);
    res.status(500).json({ error: "Failed to confirm payment" });
  } finally {
    client.release();
  }
});

// ---------------- Google Calendar: create event for offline order ----------------
app.post("/calendar/add-offline-order", async (req, res) => {
  if (!googleCredentials) return res.status(500).json({ success: false, message: "Google Calendar not configured" });

  const { orderId } = req.body;
  if (!orderId) return res.status(400).json({ success: false, message: "Missing orderId" });

  try {
    // 1. Fetch offline order
    const orderRes = await pool.query(`SELECT * FROM offline_orders WHERE id = $1`, [orderId]);

    if (orderRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const order = orderRes.rows[0];

    // Use scheduled_at (as per offline_orders insert) — adjust if your column differs
    const startDateTime = order.scheduled_at || order.scheduled_date || null;
    if (!startDateTime) {
      return res.status(400).json({ success: false, message: "Order missing scheduled time" });
    }

    // Build event payload (avoid referencing fields that might not exist)
    const event = {
      summary: `Offline Order #${orderId}`,
      description: `User ID: ${order.user_id || ""}\nAddress: ${order.address || ""}\nNote: ${order.note || ""}`,
      start: { dateTime: new Date(startDateTime).toISOString() },
      end: { dateTime: new Date(new Date(startDateTime).getTime() + 30 * 60000).toISOString() },
    };

    // Insert event into Google Calendar
    const auth = getGoogleClient();
    const calendar = google.calendar({ version: "v3", auth });

    // calendarId could be the service account's calendar or 'primary' depending on setup
    await calendar.events.insert({
      calendarId: "primary",
      resource: event,
    });

    res.json({ success: true, message: "Event added to Google Calendar" });
  } catch (err) {
    console.error("Calendar API error:", err);
    res.status(500).json({ success: false, message: "Calendar API failed" });
  }
});

// ---------------- Health ----------------
app.get("/health", (req, res) => res.json({ ok: true }));

// ---------------- Start server ----------------
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));


