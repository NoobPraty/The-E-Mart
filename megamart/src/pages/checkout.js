// src/pages/Checkout.jsx
import React, { useState, useEffect } from "react";
import "../styles/checkout.css";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

/**
 * Hybrid Checkout:
 * - Primary backend: http://localhost:5000 (cart + /checkout)
 * - After backend order created, synchronise to Supabase (orders, order_items, order_tracking)
 *
 * Preserves:
 * - wholesale price display (if present in cart items from backend)
 * - offline scheduling (scheduled_date + reminder_time for COD)
 * - Supabase fallback for fetching cart if backend unreachable
 */

const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

const Checkout = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    payment: "",
    scheduled_date: "",
    reminder_time: "",
  });

  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetchingCart, setFetchingCart] = useState(false);

  // Try to fetch cart from backend first; fallback to Supabase cart if backend fails
  const fetchCart = async () => {
    if (!user) return;
    setFetchingCart(true);

    // Primary: backend
    try {
      const res = await fetch(`${API}/cart/${user.id}`);
      if (!res.ok) throw new Error("Backend cart fetch failed");
      const data = await res.json();

      // Expecting backend items shaped like:
      // { cart_id, product_id, name, price, quantity, wholesale_price?, stock? , image? }
      setCart(
        (data || []).map((it) => ({
          cart_id: it.cart_id ?? it.id ?? null,
          product_id: it.product_id ?? it.productId ?? null,
          name: it.name ?? it.product_name ?? "Product",
          price: Number(it.price ?? it.unit_price ?? 0), // already wholesale-aware from backend
          quantity: Number(it.quantity ?? 1),
          wholesale_price:
            it.wholesale_price != null ? Number(it.wholesale_price) : null,
          stock: it.stock ?? null,
        }))
      );
      setFetchingCart(false);
      return;
    } catch (err) {
      console.warn("Backend cart fetch failed, falling back to Supabase:", err);
    }

    // Fallback: Supabase
    try {
      const { data, error } = await supabase
        .from("cart")
        .select("id, quantity, product_id, wholesale_price, products(*)")
        .eq("user_id", user.id);

      if (error) throw error;

      if (data) {
        const transformed = data.map((item) => {
          const basePrice = Number(item.products?.price ?? 0);
          const wholesalePrice =
            item.wholesale_price != null
              ? Number(item.wholesale_price)
              : null;

          return {
            cart_id: item.id,
            product_id: item.product_id,
            name: item.products?.name ?? "Product",
            // ✅ Use wholesale price if present, else normal price
            price: wholesalePrice != null ? wholesalePrice : basePrice,
            quantity: Number(item.quantity ?? 1),
            wholesale_price: wholesalePrice,
            stock: item.products?.stock ?? null,
          };
        });
        setCart(transformed);
      }
    } catch (err) {
      console.error("Supabase cart fetch failed:", err);
      setCart([]);
    } finally {
      setFetchingCart(false);
    }
  };

  useEffect(() => {
    fetchCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Totals
  const itemTotal = cart.reduce(
    (sum, item) => sum + Number(item.price) * Number(item.quantity),
    0
  );
  const DELIVERY = 40;
  const total = itemTotal + DELIVERY;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((s) => ({ ...s, [name]: value }));
  };

  // After backend checkout responds with order_id, sync to Supabase
  const syncOrderToSupabase = async (backendOrderId) => {
    if (!user || !backendOrderId) return;

    try {
      // Insert order into Supabase (link backend_order_id so we can trace)
      const orderPayload = {
        user_id: user.id,
        total,
        address: formData.address,
        payment_method: formData.payment,
        status: formData.payment === "cod" ? "placed" : "pending_payment",
        mode: formData.payment === "cod" ? "offline" : "online",
        backend_order_id: backendOrderId,
        scheduled_date:
          formData.payment === "cod" ? formData.scheduled_date : null,
        reminder_time:
          formData.payment === "cod" ? formData.reminder_time : null,
        created_at: new Date().toISOString(),
      };

      const { data: supaOrder, error: orderErr } = await supabase
        .from("orders")
        .insert(orderPayload)
        .select("id")
        .single();

      if (orderErr) {
        console.error("Supabase: failed to insert order", orderErr);
        return;
      }

      const supaOrderId = supaOrder.id;

      // Insert order items
      for (const item of cart) {
        await supabase.from("order_items").insert({
          order_id: supaOrderId,
          product_id: item.product_id,
          quantity: item.quantity,
          price: item.price,
          backend_cart_id: item.cart_id ?? null,
        });

        // Update product stock if product exists and stock info passed
        if (item.stock != null) {
          const newStock = Number(item.stock) - Number(item.quantity);
          await supabase
            .from("products")
            .update({ stock: newStock < 0 ? 0 : newStock })
            .eq("id", item.product_id);
        }
      }

      // Insert tracking rows
      await supabase.from("order_tracking").insert({
        order_id: supaOrderId,
        status: "placed",
        message: "Order placed (synced from backend)",
      });

      if (formData.payment === "cod") {
        await supabase.from("order_tracking").insert({
          order_id: supaOrderId,
          status: "scheduled",
          message: `Scheduled for delivery on ${formData.scheduled_date} at ${formData.reminder_time}`,
        });
      }

      // Clear Supabase cart entries for this user (optional but useful)
      try {
        await supabase.from("cart").delete().eq("user_id", user.id);
      } catch (err) {
        // not fatal
        console.warn("Failed to clear Supabase cart after sync:", err);
      }
    } catch (err) {
      console.error("Error syncing order to Supabase:", err);
      // Do not throw — keep sync non-blocking
    }
  };

  // PLACE ORDER flow (primary uses backend checkout)
  const placeOrder = async () => {
    const {
      name,
      phone,
      email,
      address,
      payment,
      scheduled_date,
      reminder_time,
    } = formData;

    // basic validation
    if (!name || !phone || !email || !address || !payment) {
      alert("Please fill all fields");
      return;
    }

    // COD requires scheduling UI
    if (payment === "cod" && (!scheduled_date || !reminder_time)) {
      alert(
        "Please select delivery date and reminder time for COD offline order."
      );
      return;
    }

    if (!user) {
      alert("Please login first");
      navigate("/login");
      return;
    }

    if (cart.length === 0) {
      alert("Cart empty");
      return;
    }

    setLoading(true);

    try {
      // Call backend checkout
      const res = await fetch(`${API}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.id,
          address,
          payment_method: payment,
          // include scheduled data for backend if COD
          ...(payment === "cod"
            ? { scheduled_date: scheduled_date, reminder_time: reminder_time }
            : {}),
        }),
      });

      if (!res.ok) {
        const txt = await res.text().catch(() => null);
        throw new Error(`Checkout failed: ${res.status} ${txt ?? ""}`);
      }

      const data = await res.json();

      if (!data.success) {
        alert(data.error || "Order failed");
        setLoading(false);
        return;
      }

      const backendOrderId = data.order_id ?? data.id ?? null;

      // Sync to Supabase in background (non-blocking)
      syncOrderToSupabase(backendOrderId).catch((err) =>
        console.error("Background Supabase sync error:", err)
      );

      // Clear backend cart (optional - depend on backend API; try best-effort)
      try {
        await fetch(`${API}/cart/clear/${user.id}`, { method: "POST" });
      } catch (err) {
        // non-fatal
        console.warn("Failed to clear backend cart:", err);
      }

      // Navigate depending on payment method
      alert("Order Placed! Order ID: " + backendOrderId);
      if (payment === "cod") {
        navigate(`/feedback?orderId=${backendOrderId}`);
      } else {
        navigate(`/payment/${backendOrderId}`, {
          state: { orderId: backendOrderId, amount: total, method: payment },
        });
      }
    } catch (err) {
      console.error("Place order error:", err);
      alert("Checkout failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="checkout-page">
      <div className="checkout-container">
        <h1>Checkout</h1>

        {/* Billing Details */}
        <div className="checkout-section">
          <h2>Billing Details</h2>
          <input
            type="text"
            name="name"
            placeholder="Full Name"
            value={formData.name}
            onChange={handleChange}
          />
          <input
            type="text"
            name="phone"
            placeholder="Phone Number"
            value={formData.phone}
            onChange={handleChange}
          />
          <input
            type="email"
            name="email"
            placeholder="Email Address"
            value={formData.email}
            onChange={handleChange}
          />
          <textarea
            name="address"
            placeholder="Delivery Address"
            value={formData.address}
            onChange={handleChange}
          />
        </div>

        {/* Payment */}
        <div className="checkout-section">
          <h2>Payment Method</h2>
          <div className="payment-options">
            <label>
              <input
                type="radio"
                name="payment"
                value="card"
                onChange={handleChange}
                checked={formData.payment === "card"}
              />{" "}
              Card
            </label>
            <label>
              <input
                type="radio"
                name="payment"
                value="upi"
                onChange={handleChange}
                checked={formData.payment === "upi"}
              />{" "}
              UPI
            </label>
            <label>
              <input
                type="radio"
                name="payment"
                value="cod"
                onChange={handleChange}
                checked={formData.payment === "cod"}
              />{" "}
              COD
            </label>
          </div>
        </div>

        {/* Offline schedule UI for COD */}
        {formData.payment === "cod" && (
          <div className="checkout-section">
            <h2>Offline Delivery Schedule</h2>

            <label>Delivery Date:</label>
            <input
              type="date"
              name="scheduled_date"
              value={formData.scheduled_date}
              onChange={handleChange}
            />

            <label>Reminder Time:</label>
            <input
              type="time"
              name="reminder_time"
              value={formData.reminder_time}
              onChange={handleChange}
            />
          </div>
        )}

        {/* Order Summary */}
        <div className="checkout-section">
          <h2>Order Summary</h2>

          {fetchingCart && <p>Loading cart...</p>}

          {cart.length === 0 && !fetchingCart && <p>Your cart is empty.</p>}

          {cart.map((item) => (
            <div key={item.cart_id ?? item.product_id} className="summary-item">
              <p>
                {item.name} × {item.quantity}
                {item.wholesale_price != null && (
                  <span style={{ color: "orange", marginLeft: 8 }}>
                    • wholesale price
                  </span>
                )}
              </p>
              <p>
                ₹{" "}
                {(Number(item.price) * Number(item.quantity)).toFixed(2)}
              </p>
            </div>
          ))}

          <hr />
          <p>Subtotal: ₹{itemTotal.toFixed(2)}</p>
          <p>Delivery: ₹{DELIVERY.toFixed(2)}</p>
          <h3>Total: ₹{total.toFixed(2)}</h3>
        </div>

        <button
          className="place-order-btn"
          onClick={placeOrder}
          disabled={loading}
        >
          {loading ? "Processing…" : "Place Order"}
        </button>
      </div>
    </div>
  );
};

export default Checkout;