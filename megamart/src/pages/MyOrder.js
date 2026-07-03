// src/pages/my-orders.jsx
import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  // Replace with your auth mechanism. We assume user_id saved in localStorage.
  const userId =
    typeof window !== "undefined" ? localStorage.getItem("user_id") : null;

  useEffect(() => {
    if (!userId) {
      setErr("Not logged in (user_id missing). Save user_id in localStorage to test.");
      setLoading(false);
      return;
    }

    async function fetchOrders() {
      try {
        setLoading(true);

        // Fetch using backend route
        const res = await axios.get(`${API}/orders/user/${userId}`);
        setOrders(res.data.orders || res.data || []);
        setErr(null);
      } catch (e) {
        console.error("Fetch orders error:", e?.response?.data || e.message);
        setErr("Could not fetch orders. Ensure backend has GET /orders/user/:userId.");
        setOrders([]);
      } finally {
        setLoading(false);
      }
    }

    fetchOrders();
  }, [userId]);

  return (
    <div className="module-container">
      <h1 className="module-title">My Orders</h1>

      {loading && <p>Loading…</p>}
      {err && <p style={{ color: "crimson" }}>{err}</p>}

      {!loading && orders.length === 0 && (
        <p className="module-card">No orders found.</p>
      )}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {orders.map((o) => (
          <li key={o.id} className="module-card" style={{ marginBottom: 16 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <strong style={{ fontSize: 18 }}>Order #{o.id}</strong>
                <div>
                  Status: <em>{o.status}</em>
                </div>
                <div>Total: ₹{o.total}</div>
                <div>
                  Placed:{" "}
                  {new Date(
                    o.created_at || o.createdAt || o.created_at
                  ).toLocaleString()}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                }}
              >
                <Link href={`/order/${o.id}`}>
                  <a className="module-btn" style={{ textDecoration: "none" }}>
                    View
                  </a>
                </Link>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <p style={{ marginTop: 20, color: "#666" }}>
        Developer note: If backend route <code>/orders/user/:userId</code> does not
        exist, you need to add it.
      </p>
    </div>
  );
}