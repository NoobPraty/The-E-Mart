// src/pages/RetailerOrderDetails.jsx
import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

const API = process.env.REACT_APP_SERVER_URL || process.env.REACT_APP_API_URL || "http://localhost:5000";

export default function RetailerOrderDetails() {
  const { orderId } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [tracking, setTracking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusUpdating, setStatusUpdating] = useState(false);

  useEffect(() => {
    if (orderId) loadOrder();
  }, [orderId]);

  async function loadOrder() {
    setLoading(true);

    try {
      const url = `${API}/orders/${orderId}`;
      console.log("Loading retailer order:", url);

      const res = await fetch(url);

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        console.error("Bad response:", text);
        alert("Unable to load order details.");
        navigate("/retailer/dashboard");
        return;
      }

      let data;
      try {
        data = await res.json();
      } catch (e) {
        console.error("Non-JSON error:", e);
        alert("Invalid response from server.");
        navigate("/retailer/dashboard");
        return;
      }

      if (!data || data.error) {
        alert("Order not found.");
        navigate("/retailer/dashboard");
        return;
      }

      setOrder(data.order);
      setItems(data.items || []);
      setTracking(data.tracking || []);
    } catch (err) {
      console.error("Load order failed:", err);
      alert("Could not load order.");
      navigate("/retailer/dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(newStatus) {
    setStatusUpdating(true);
    try {
      const url = `${API}/order/status`;

      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: orderId,
          status: newStatus,
          message: `Order marked as ${newStatus}`,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.success) {
        alert(data?.error || "Failed to update status");
        return;
      }

      loadOrder();
    } catch (err) {
      console.error("Status update failed:", err);
      alert("Failed to update status");
    } finally {
      setStatusUpdating(false);
    }
  }

  if (loading) return <div style={{ padding: 20 }}>Loading...</div>;
  if (!order) return <div style={{ padding: 20 }}>Order not found.</div>;

  return (
    <div style={{ padding: 20, maxWidth: 900, margin: "0 auto" }}>
      <button
        onClick={() => navigate(-1)}
        style={{
          padding: "6px 12px",
          marginBottom: 20,
          border: "1px solid #ccc",
          borderRadius: 6,
          background: "white",
          cursor: "pointer",
        }}
      >
        ← Back
      </button>

      <h1 style={{ marginBottom: 10 }}>Order #{orderId}</h1>

      <p>Status: <strong>{order.status}</strong></p>
      <p>Payment: {order.payment_method}</p>
      <p>Total: ₹{Number(order.total).toFixed(2)}</p>
      <p>Placed: {new Date(order.created_at).toLocaleString()}</p>

      <h2 style={{ marginTop: 30 }}>Update Status</h2>
      <div style={{ display: "flex", gap: 10, marginBottom: 30, flexWrap: "wrap" }}>
        {["placed","confirmed","packed","shipped","out_for_delivery","delivered"].map((s) => (
          <button
            key={s}
            disabled={statusUpdating}
            onClick={() => updateStatus(s)}
            style={{
              padding: "6px 10px",
              borderRadius: 6,
              border: "1px solid #aaa",
              cursor: statusUpdating ? "not-allowed" : "pointer",
              background: order.status === s ? "#1976d2" : "white",
              color: order.status === s ? "white" : "black",
            }}
          >
            {s.replace(/_/g, " ").toUpperCase()}
          </button>
        ))}
      </div>

      <hr />

      <h2>Items</h2>
      <table width="100%" border="1" cellPadding="8" style={{ borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th>Product</th>
            <th>Qty</th>
            <th>Price</th>
            <th>Subtotal</th>
          </tr>
        </thead>

        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>{i.product_name || i.name}</td>
              <td>{i.quantity}</td>
              <td>₹{i.price}</td>
              <td>₹{i.quantity * i.price}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <hr style={{ margin: "30px 0" }} />

      <h2>Tracking Timeline</h2>

      {tracking.length === 0 ? (
        <p>No tracking yet.</p>
      ) : (
        <ul>
          {tracking.map((t) => (
            <li key={t.id} style={{ marginBottom: 8 }}>
              <strong>{t.status}</strong> — {t.message}
              <div style={{ fontSize: "0.8rem", color: "#666" }}>
                {new Date(t.created_at).toLocaleString()}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
