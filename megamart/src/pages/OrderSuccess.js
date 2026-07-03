import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/OrderSuccess.css"; // optional CSS file

export default function OrderSuccess() {
  const navigate = useNavigate();

  useEffect(() => {
    // Auto-redirect to feedback AFTER 3 seconds (optional)
    const t = setTimeout(() => {
      navigate("/feedback");
    }, 3000);

    return () => clearTimeout(t);
  }, [navigate]);

  return (
    <div className="order-success-container">
      <div className="success-card">
        <div className="success-icon">✔</div>

        <h1>Order Placed Successfully!</h1>
        <p>Your order has been confirmed and will be delivered soon.</p>

        <div className="success-buttons">
          <button onClick={() => navigate("/orders")} className="success-btn">
            View My Orders
          </button>

          <button onClick={() => navigate("/")} className="success-btn secondary">
            Continue Shopping
          </button>

          <button
            onClick={() => navigate("/feedback")}
            className="success-btn highlight"
          >
            Leave Feedback
          </button>
        </div>
      </div>
    </div>
  );
}