// src/pages/OrderTracking.jsx
import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

/**
 * Order tracking / details page for customers.
 * Route: /order/:orderId
 */

export default function OrderTracking() {
  const { orderId } = useParams();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderId) return;
    load();
  }, [orderId]);

  const load = async () => {
    setLoading(true);
    try {
      const { data: oData } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (oData) setOrder(oData);

      const { data: itemsData } = await supabase
        .from("order_items")
        .select("id, product_id, quantity, price, products(*)")
        .eq("order_id", orderId);

      if (itemsData) setItems(itemsData);

      const { data: tData } = await supabase
        .from("order_tracking")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: true });

      if (tData) setTimeline(tData);
    } catch (err) {
      console.error("Load order error:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div style={{ padding: 20 }}>Loading order…</div>;
  if (!order) return <div style={{ padding: 20 }}>Order not found.</div>;

  // -------------------------------------------------------
  // NEW: Delivery progress steps (Amazon style)
  // -------------------------------------------------------
  const steps = ["placed", "packed", "shipped", "delivered"];
  const currentIndex = steps.indexOf(order.status?.toLowerCase());

  // Generate estimated delivery date (Adds 4 days)
  const estDelivery = new Date(order.created_at);
  estDelivery.setDate(estDelivery.getDate() + 4);

  return (
    <div style={{ padding: 20, maxWidth: 900, margin: "0 auto" }}>
      <Link to="/" style={{ color: "#2f59ff", textDecoration: "none" }}>
        ← Home
      </Link>

      <h1 style={{ marginTop: 10 }}>Order #{order.id}</h1>

      {/* ========================================================= */}
      {/* NEW SECTION — ESTIMATED DELIVERY + PROGRESS BAR          */}
      {/* ========================================================= */}
      <div style={{ ...card, marginBottom: 20 }}>
        <h3 style={{ margin: 0 }}>Delivery Progress</h3>

        {/* Estimated Delivery */}
        <p style={{ margin: "6px 0", color: "#444" }}>
          <strong>Estimated Delivery:</strong>{" "}
          {estDelivery.toDateString()}
        </p>

        {/* Progress Bar */}
        <div style={{ display: "flex", marginTop: 16 }}>
          {steps.map((s, i) => (
            <div key={s} style={{ flex: 1, textAlign: "center" }}>
              <div
                style={{
                  height: 10,
                  background: i <= currentIndex ? "#4caf50" : "#ccc",
                  borderRadius: 10,
                }}
              ></div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 13,
                  color: i <= currentIndex ? "#4caf50" : "#777",
                  fontWeight: i <= currentIndex ? 700 : 500,
                  textTransform: "capitalize",
                }}
              >
                {s}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================= */}
      {/* MAIN CONTENT                                             */}
      {/* ========================================================= */}
      <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <div style={{ color: "#666" }}>Status</div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>
                  {order.status}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ color: "#666" }}>Total</div>
                <div style={{ fontWeight: 700 }}>
                  ₹{Number(order.total || 0).toFixed(2)}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div style={{ color: "#666", fontSize: 13 }}>Placed</div>
              <div>{new Date(order.created_at).toLocaleString()}</div>
            </div>
          </div>

          {/* NEW — SHIPPING ADDRESS */}
          <div style={{ marginTop: 14, ...card }}>
            <h3 style={{ marginTop: 0 }}>Shipping Address</h3>
            <p style={{ margin: 0, lineHeight: 1.5 }}>{order.address}</p>
          </div>

          {/* NEW — PAYMENT METHOD */}
          <div style={{ marginTop: 14, ...card }}>
            <h3 style={{ marginTop: 0 }}>Payment Method</h3>
            <p style={{ margin: 0, textTransform: "uppercase" }}>
              {order.payment_method}
            </p>
          </div>

          {/* ITEMS LIST */}
          <div style={{ marginTop: 14, ...card }}>
            <h3 style={{ marginTop: 0 }}>Items</h3>
            <div>
              {items.map((it) => (
                <div
                  key={it.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    padding: "8px 0",
                    borderBottom: "1px solid #f1f1f1",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {it.products?.name || `Product ${it.product_id}`}
                    </div>
                    <div style={{ fontSize: 13, color: "#666" }}>
                      {it.quantity} × ₹{it.price}
                    </div>
                  </div>
                  <div style={{ alignSelf: "center" }}>
                    ₹{(it.price * it.quantity).toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR — TIMELINE */}
        <div style={{ width: 320 }}>
          <div style={card}>
            <h3 style={{ marginTop: 0 }}>Tracking Timeline</h3>
            {timeline.length === 0 && (
              <div style={{ color: "#666" }}>No events yet.</div>
            )}
            <ol style={{ paddingLeft: 14 }}>
              {timeline.map((t) => (
                <li key={t.id} style={{ marginBottom: 10 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      color:
                        t.status === "delivered" ? "#4caf50" : "#333",
                    }}
                  >
                    {t.status}
                  </div>
                  <div style={{ fontSize: 13, color: "#444" }}>
                    {t.message}
                  </div>
                  <div style={{ fontSize: 12, color: "#888" }}>
                    {new Date(t.created_at).toLocaleString()}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div style={{ marginTop: 12, ...card }}>
            <h4 style={{ marginTop: 0 }}>Help</h4>
            <div style={{ fontSize: 14, color: "#444" }}>
              For issues, contact customer support.
            </div>

            <div style={{ marginTop: 12 }}>
              <Link to="/orders" style={{ color: "#2f59ff" }}>
                My Orders
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// small style helper
const card = {
  background: "#fff",
  padding: 14,
  borderRadius: 10,
  boxShadow: "0 6px 20px rgba(25,54,255,0.06)",
  marginBottom: 10,
};