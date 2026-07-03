// src/pages/order/[id].jsx
import { useRouter } from "next/router";
import { useEffect, useState, useRef } from "react";
import axios from "axios";
import Link from "next/link";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function OrderDetailsPage() {
  const router = useRouter();
  const { id } = router.query;

  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState([]);
  const [loading, setLoading] = useState(true);

  const [statusToSet, setStatusToSet] = useState("");
  const [message, setMessage] = useState("");

  const pollRef = useRef(null);

  useEffect(() => {
    if (!id) return;

    const fetchOrderAndTracking = async () => {
      try {
        setLoading(true);

        // fetch order details
        const orderRes = await axios.get(`${API}/orders/${id}`).catch(() => null);
        if (orderRes && orderRes.data)
          setOrder(orderRes.data.order || orderRes.data);

        // fetch tracking
        const tRes = await axios.get(`${API}/order/tracking/${id}`);
        setTracking(tRes.data || []);
      } catch (e) {
        console.error("Error loading order:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchOrderAndTracking();

    // polling fallback
    pollRef.current = setInterval(async () => {
      try {
        const tRes = await axios.get(`${API}/order/tracking/${id}`);
        setTracking(tRes.data || []);

        const orderRes = await axios.get(`${API}/orders/${id}`).catch(() => null);
        if (orderRes && orderRes.data)
          setOrder(orderRes.data.order || orderRes.data);
      } catch (e) {}
    }, 6000);

    return () => clearInterval(pollRef.current);
  }, [id]);

  const handleUpdateStatus = async () => {
    if (!statusToSet) return alert("Select a status.");

    try {
      const res = await axios.put(`${API}/order/status`, {
        order_id: id,
        status: statusToSet,
        message,
      });

      // refresh after update
      const tRes = await axios.get(`${API}/order/tracking/${id}`);
      setTracking(tRes.data || []);

      const orderRes = await axios.get(`${API}/orders/${id}`).catch(() => null);
      if (orderRes && orderRes.data)
        setOrder(orderRes.data.order || orderRes.data);

      alert(res.data.message || "Status updated!");
      setMessage("");
    } catch (e) {
      console.error("Update error:", e?.response?.data || e.message);
      alert("Failed to update. Check console.");
    }
  };

  return (
    <div className="module-container">

      {/* BACK LINK */}
      <Link href="/my-orders">
        <a style={{ display: "inline-block", marginBottom: 20 }}>
          &larr; Back to Orders
        </a>
      </Link>

      <h1 className="module-title">Order Details</h1>

      {loading && <p>Loading…</p>}

      {!loading && !order && (
        <p className="module-card">Order not found.</p>
      )}

      {/* ORDER INFO */}
      {order && (
        <div className="module-card">
          <h2>Order #{order.id}</h2>
          <p><strong>Status:</strong> {order.status}</p>
          <p><strong>Total:</strong> ₹{order.total}</p>
          <p>
            <strong>Placed:</strong>{" "}
            {new Date(order.created_at || order.createdAt).toLocaleString()}
          </p>

          <h3 style={{ marginTop: 12 }}>Items</h3>
          <ul style={{ marginLeft: 18 }}>
            {(order.items || order.order_items || []).map((it, idx) => {
              const name =
                it.name || it.product_name || it.title || `Product ${it.product_id || idx}`;
              const qty = it.quantity || it.qty || it.count || 1;
              const price = it.price || it.unit_price || 0;

              return (
                <li key={idx} style={{ marginBottom: 5 }}>
                  {name} — {qty} × ₹{price}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* TRACKING TIMELINE */}
      <h2 className="module-title" style={{ fontSize: 22 }}>
        Tracking Timeline
      </h2>

      <div className="module-card">
        <div className="timeline">
          {tracking.length === 0 && <p>No tracking events yet.</p>}

          {tracking.map((t) => (
            <div key={t.id || JSON.stringify(t)} className="timeline-item">
              <div className="timeline-status">{t.status}</div>
              <div className="timeline-time">
                {new Date(t.created_at || t.time).toLocaleString()}
              </div>
              <div>{t.message}</div>
            </div>
          ))}
        </div>
      </div>

      {/* UPDATE STATUS */}
      <div className="module-card">
        <h3>Update Status (Seller Only)</h3>

        <select
          className="feedback-input"
          value={statusToSet}
          onChange={(e) => setStatusToSet(e.target.value)}
        >
          <option value="">-- choose status --</option>
          <option value="placed">placed</option>
          <option value="confirmed">confirmed</option>
          <option value="shipped">shipped</option>
          <option value="out_for_delivery">out_for_delivery</option>
          <option value="delivered">delivered</option>
          <option value="cancelled">cancelled</option>
        </select>

        <input
          className="feedback-input"
          placeholder="message (optional)"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />

        <button className="module-btn" onClick={handleUpdateStatus}>
          Update
        </button>

        <p style={{ fontSize: 12, marginTop: 5, opacity: 0.7 }}>
          Note: Add authentication checks on backend for production.
        </p>
      </div>
    </div>
  );
}