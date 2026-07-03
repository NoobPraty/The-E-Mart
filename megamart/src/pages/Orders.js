// src/pages/Orders.jsx
import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/orders.css";

const Orders = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }

    const loadOrders = async () => {
      setLoading(true);

      const { data, error } = await supabase
        .from("orders")
        .select("id, total, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (!error && data) {
        setOrders(data);
      }

      setLoading(false);
    };

    loadOrders();
  }, [user, navigate]);

  return (
    <div className="orders-page">
      <h1>My Orders</h1>

      {loading ? (
        <p className="empty-msg">Loading orders…</p>
      ) : orders.length === 0 ? (
        <p className="empty-msg">No orders placed yet.</p>
      ) : (
        <div className="orders-list">
          {orders.map((o) => (
            <div key={o.id} className="order-card">
              <div className="order-header">
                <h3>Order #{o.id}</h3>
                <span className={`status ${o.status}`}>{o.status}</span>
              </div>

              <div className="order-details">
                <p>
                  <b>Total:</b> ₹{Number(o.total || 0).toFixed(2)}
                </p>
                <p>
                  <b>Date:</b>{" "}
                  {new Date(o.created_at).toLocaleString()}
                </p>
              </div>

              <button
                className="view-btn"
                onClick={() => navigate(`/order/${o.id}`)}
              >
                View Details
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Orders;