import React, { useEffect, useState } from "react";

const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

export default function AdminOfflineOrders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState({}); // map orderId -> boolean
  const [error, setError] = useState(null);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API}/offline-orders`);
      const data = await res.json();
      setOrders(data || []);
    } catch (e) {
      console.error("Failed to load offline orders:", e);
      setError("Failed to load offline orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleConvert = async (offlineOrder) => {
    if (!window.confirm(`Convert offline order #${offlineOrder.id} to real order?`)) return;


    setProcessing((p) => ({ ...p, [offlineOrder.id]: true }));

    try {
      const res = await fetch(`${API}/orders/offline/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offline_order_id: offlineOrder.id,
          user_id: offlineOrder.user_id
        })
      });

      const data = await res.json();
      if (!res.ok) {
        alert("Conversion failed: " + (data.error || JSON.stringify(data)));
      } else {
        alert("Converted! New order id: " + data.new_order_id);
        // refresh list
        await fetchOrders();
      }
    } catch (e) {
      console.error("Convert error:", e);
      alert("Conversion failed (see console)");
    } finally {
      setProcessing((p) => ({ ...p, [offlineOrder.id]: false }));
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h1>Admin — Offline Orders</h1>

      {loading && <p>Loading…</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {!loading && orders.length === 0 && <p>No offline orders found.</p>}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {orders.map((o) => (
          <li key={o.id} style={{ border: "1px solid #eee", padding: 12, marginBottom: 12, borderRadius: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>Offline Order #{o.id}</strong>
                <div>User: {o.user_id}</div>
                <div>Address: {o.address || "—"}</div>
                <div>Payment: {o.payment_method || "—"}</div>
                <div>Scheduled: {o.scheduled_date || "—"}</div>
                <div>Status: <em>{o.status || "—"}</em></div>
                <div style={{ fontSize: 12, color: "#666" }}>Placed: {new Date(o.created_at).toLocaleString()}</div>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  disabled={processing[o.id]}
                  onClick={() => handleConvert(o)}
                  style={{ padding: "8px 12px", borderRadius: 6, background: "#0070f3", color: "#fff", border: "none" }}
                >
                  {processing[o.id] ? "Processing…" : "Convert"}
                </button>

                <a
                  href={`/admin/offline-order/${o.id}`}
                  style={{ padding: "8px 12px", borderRadius: 6, background: "#eee", color: "#333", textDecoration: "none", display: "inline-block" }}
                >
                  View
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}