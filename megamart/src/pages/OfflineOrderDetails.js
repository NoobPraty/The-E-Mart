// src/pages/OfflineOrderDetails.jsx
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../supabaseClient";

const OfflineOrderDetails = () => {
  const { id } = useParams();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const [status, setStatus] = useState("");

  useEffect(() => {
    loadOrderDetails();
  }, [id]);

  // ---------------------------------------------
  // LOAD ORDER + ITEMS
  // ---------------------------------------------
  async function loadOrderDetails() {
    setLoading(true);

    // Fetch order
    const { data: orderData, error: orderErr } = await supabase
      .from("offline_orders")
      .select("*")
      .eq("id", id)
      .single();

    if (orderErr) {
      console.error(orderErr);
      setLoading(false);
      return;
    }

    setOrder(orderData);
    setStatus(orderData.status);

    // Fetch items
    const { data: itemData, error: itemErr } = await supabase
      .from("offline_order_items")
      .select(`*, products(name, price, image)`)
      .eq("offline_order_id", id);

    if (itemErr) console.error(itemErr);
    else setItems(itemData || []);

    setLoading(false);
  }

  // ---------------------------------------------
  // UPDATE ORDER STATUS
  // ---------------------------------------------
  async function updateStatus() {
    setUpdating(true);

    const { error } = await supabase
      .from("offline_orders")
      .update({
        status: status,
        updated_at: new Date(),
      })
      .eq("id", id);

    setUpdating(false);

    if (error) {
      console.error(error);
      return alert("Failed to update status");
    }

    alert("Order status updated");
    loadOrderDetails();
  }

  // ---------------------------------------------
  // ADD TO GOOGLE CALENDAR (backend integration)
  // ---------------------------------------------
  async function addToGoogleCalendar() {
    try {
      const res = await fetch(
        `${process.env.REACT_APP_SERVER_URL}/calendar/add-offline-order`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: id }),
        }
      );

      const data = await res.json();

      if (data.success) {
        alert("Event added to Google Calendar!");
      } else {
        alert("Failed to add event");
      }
    } catch (err) {
      console.error(err);
      alert("Calendar API Error");
    }
  }

  // ---------------------------------------------
  // LOADING
  // ---------------------------------------------
  if (loading) return <div style={{ padding: 20 }}>Loading...</div>;

  if (!order)
    return <div style={{ padding: 20 }}>Order not found.</div>;

  // ---------------------------------------------
  // UI
  // ---------------------------------------------
  return (
    <div style={{ padding: 20, maxWidth: 800, margin: "0 auto" }}>
      <h1>Offline Order #{order.id}</h1>

      <div
        style={{
          padding: 16,
          background: "#fff",
          borderRadius: 8,
          boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
          marginBottom: 30,
        }}
      >
        <h2>Customer Details</h2>
        <p><b>Name:</b> {order.customer_name}</p>
        <p><b>Phone:</b> {order.customer_phone}</p>
        <p><b>Address:</b> {order.address}</p>

        <p>
          <b>Scheduled Delivery:</b>{" "}
          {order.scheduled_date
            ? new Date(order.scheduled_date).toLocaleString()
            : "—"}
        </p>

        <p><b>Payment Mode:</b> {order.payment_mode}</p>

        <p><b>Total Amount:</b> ₹{order.total}</p>

        <hr />

        <h3>Update Status</h3>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ padding: 8, borderRadius: 6 }}
        >
          <option value="scheduled">Scheduled</option>
          <option value="processing">Processing</option>
          <option value="packed">Packed</option>
          <option value="out_for_delivery">Out for Delivery</option>
          <option value="delivered">Delivered</option>
        </select>

        <button
          onClick={updateStatus}
          disabled={updating}
          style={{
            marginLeft: 12,
            padding: "8px 14px",
            background: "#1976d2",
            color: "white",
            borderRadius: 6,
            border: "none",
          }}
        >
          {updating ? "Updating..." : "Save"}
        </button>

        <button
          onClick={addToGoogleCalendar}
          style={{
            marginLeft: 12,
            padding: "8px 14px",
            background: "green",
            color: "white",
            borderRadius: 6,
            border: "none",
          }}
        >
          Add to Google Calendar
        </button>
      </div>

      <h2>Order Items</h2>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {items.map((i) => (
          <div
            key={i.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: 12,
              background: "#fff",
              borderRadius: 8,
              boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ display: "flex", gap: 10 }}>
              {i.products?.image && (
                <img
                  src={`${process.env.REACT_APP_SERVER_URL}/images/${i.products.image}`}
                  alt=""
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 6,
                    objectFit: "cover",
                  }}
                />
              )}

              <div>
                <b>{i.products?.name}</b>
                <p>₹{i.price} × {i.quantity}</p>
              </div>
            </div>

            <b>₹{i.price * i.quantity}</b>
          </div>
        ))}
      </div>
    </div>
  );
};

export default OfflineOrderDetails;