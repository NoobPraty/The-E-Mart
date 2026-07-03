/* FULL UPDATED FILE - NOTHING REMOVED, ONLY ADDED CODE */

import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

// 🔥 Added API URL for Google Calendar backend
const API = process.env.REACT_APP_API_URL || "http://localhost:5000";

const CreateOfflineOrder = () => {
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [items, setItems] = useState([]);

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [paymentMode, setPaymentMode] = useState("cash");

  const [loading, setLoading] = useState(false);

  // Load all products
  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    const { data, error } = await supabase.from("products").select("*");
    if (error) console.error(error);
    else setProducts(data || []);
  }

  // Add a product to the offline order list
  const addItem = (product) => {
    const existing = items.find((i) => i.product_id === product.id);
    if (existing) return alert("Item already added!");

    setItems([
      ...items,
      {
        product_id: product.id,
        name: product.name,
        price: product.price,
        quantity: 1,
      },
    ]);
  };

  const updateQty = (index, qty) => {
    const arr = [...items];
    arr[index].quantity = qty;
    setItems(arr);
  };

  const removeItem = (index) => {
    const arr = [...items];
    arr.splice(index, 1);
    setItems(arr);
  };

  // Calculate total
  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  // ⭐ FULL OFFLINE ORDER CREATION
  const saveOfflineOrder = async () => {
    if (!customerName || !phone || !address || !scheduledDate)
      return alert("Fill all fields");

    if (items.length === 0) return alert("Add at least one product");

    setLoading(true);

    // 1️⃣ INSERT OFFLINE ORDER
    const { data: order, error: orderErr } = await supabase
      .from("offline_orders")
      .insert([
        {
          user_id: user.id,
          address,
          scheduled_at: scheduledDate, // FIXED field name
          payment_method: paymentMode, // FIXED field name
          note: `Offline order for ${customerName} (${phone})`,
          status: "scheduled",
          total: total,
        },
      ])
      .select()
      .single();

    if (orderErr) {
      console.error(orderErr);
      setLoading(false);
      return alert(orderErr.message);
    }

    const orderId = order.id;

    // 2️⃣ INSERT ORDER ITEMS
    const itemsData = items.map((i) => ({
      offline_order_id: orderId,
      product_id: i.product_id,
      quantity: i.quantity,
      price: i.price,
    }));

    const { error: itemsErr } = await supabase
      .from("offline_order_items")
      .insert(itemsData);

    if (itemsErr) {
      console.error(itemsErr);
      setLoading(false);
      return alert(itemsErr.message);
    }

    // 3️⃣ REDUCE STOCK IN `products`
    for (const item of items) {
      await supabase.rpc("reduce_stock", {
        p_product_id: item.product_id,
        p_qty: item.quantity,
      });
    }

    // 4️⃣ ADD TRACKING ENTRY
    await supabase.from("order_tracking").insert({
      order_id: orderId,
      status: "scheduled",
      message: "Offline order created & scheduled",
      is_offline: true,
    });

    // 5️⃣ GOOGLE CALENDAR EVENT
    try {
      await fetch(`${API}/calendar/add-offline-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          customerName,
          phone,
          address,
          scheduledDate,
        }),
      });
    } catch (err) {
      console.warn("Calendar Error:", err);
    }

    setLoading(false);
    alert("Offline Order Created Successfully!");

    // reset fields
    setItems([]);
    setCustomerName("");
    setPhone("");
    setAddress("");
    setScheduledDate("");
  };

  return (
    <div style={{ padding: 20 }}>
      <h1>Create Offline Order</h1>

      <div style={{ maxWidth: 600 }}>
        <input
          type="text"
          placeholder="Customer Name"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
        /><br/><br/>

        <input
          type="text"
          placeholder="Phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        /><br/><br/>

        <textarea
          placeholder="Address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        /><br/><br/>

        <label>Scheduled Delivery Date:</label><br/>
        <input
          type="datetime-local"
          value={scheduledDate}
          onChange={(e) => setScheduledDate(e.target.value)}
        /><br/><br/>

        <label>Payment Mode:</label><br/>
        <select
          value={paymentMode}
          onChange={(e) => setPaymentMode(e.target.value)}
        >
          <option value="cash">Cash</option>
          <option value="online">Online</option>
        </select>
      </div>

      <hr />

      <h2>Add Products</h2>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {products.map((p) => (
          <div
            key={p.id}
            style={{
              border: "1px solid #ccc",
              padding: 10,
              borderRadius: 6,
              width: 200,
            }}
          >
            <b>{p.name}</b>
            <p>₹{p.price}</p>
            <button onClick={() => addItem(p)}>Add</button>
          </div>
        ))}
      </div>

      <hr />

      <h2>Offline Order Items</h2>
      {items.length === 0 && <p>No items added.</p>}

      {items.map((i, index) => (
        <div
          key={index}
          style={{
            display: "flex",
            justifyContent: "space-between",
            maxWidth: 500,
            padding: "6px 0",
          }}
        >
          <span>{i.name}</span>
          <input
            type="number"
            value={i.quantity}
            min="1"
            onChange={(e) => updateQty(index, Number(e.target.value))}
            style={{ width: 60 }}
          />
          <span>₹{i.price * i.quantity}</span>
          <button onClick={() => removeItem(index)}>X</button>
        </div>
      ))}

      <h3>Total: ₹{total.toFixed(2)}</h3>

      <button disabled={loading} onClick={saveOfflineOrder}>
        {loading ? "Saving..." : "Save Offline Order"}
      </button>
    </div>
  );
};

export default CreateOfflineOrder;