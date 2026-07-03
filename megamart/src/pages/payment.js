/* -------------------------------------------------------
   src/pages/Payment.jsx  (FULL FIXED VERSION)
------------------------------------------------------- */
import React, { useState, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/payment.css";

const API = process.env.REACT_APP_SERVER_URL || "http://localhost:5000";

export default function PaymentPage() {
  const { user } = useAuth();
  const { orderId: paramOrderId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const orderId = paramOrderId || location.state?.orderId;
  const amount = Number(location.state?.amount || 0);
  const methodFromState = location.state?.method || "card";

  const [method, setMethod] = useState(methodFromState);
  const [card, setCard] = useState({ number: "", expiry: "", cvv: "", name: "" });
  const [upiRef, setUpiRef] = useState("");

  const [stage, setStage] = useState("pay"); // pay | processing | result
  const [result, setResult] = useState(null);

  const onCardChange = (e) => {
    const { name, value } = e.target;
    setCard((prev) => ({ ...prev, [name]: value }));
  };

  const simulatePayment = async () => {
    if (!orderId) return alert("Missing order ID");

    if (method === "card") {
      if (!card.number || !card.expiry || !card.cvv || !card.name)
        return alert("Please fill card details");
    }

    if (method === "upi") {
      if (upiRef.trim().length < 4)
        return alert("Enter test UPI reference");
    }

    setStage("processing");
    await new Promise((r) => setTimeout(r, 1200));

    let status = "pending";
    let message = "Pending verification";

    if (method === "card") {
      const num = card.number.replace(/\s+/g, "");
      const lastDigit = num[num.length - 1];

      if (num === "4242424242424242") {
        status = "success";
        message = "Test card approved";
      } else if (!isFinite(Number(lastDigit))) {
        status = "failed";
        message = "Invalid card number";
      } else if (Number(lastDigit) % 2 === 0) {
        status = "success";
        message = "Test card successful";
      } else {
        status = "failed";
        message = "Test card declined";
      }
    }

    if (method === "upi") {
      const last = upiRef.trim().slice(-1);
      if (isFinite(Number(last)) && Number(last) % 2 === 0) {
        status = "success";
        message = "UPI test success";
      } else {
        status = "failed";
        message = "UPI test failed";
      }
    }

    await new Promise((r) => setTimeout(r, 600));

    setStage("result");
    setResult({ status, message });

    // 🔥 Backend MUST be updated (no Supabase!)
    if (status === "success") {
      try {
        await fetch(`${API}/orders/${orderId}/confirm-payment`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        console.error("Backend payment confirm failed:", err);
      }
    }

    setTimeout(() => {
      if (status === "success") {
        navigate(`/feedback?orderId=${orderId}`);
      } else {
        alert("Payment failed. Retry from order page.");
        navigate(`/order/${orderId}`);
      }
    }, 1200);
  };

  return (
    <div className="payment-wrapper">
      <div className="payment-card">

        <h1 className="payment-title">Test Payment Gateway</h1>
        <p className="payment-amount">
          Amount: ₹{amount}
        </p>

        {stage === "pay" && (
          <>
            <div className="payment-methods">
              <label>
                <input type="radio" checked={method === "card"} onChange={() => setMethod("card")} /> Card
              </label>

              <label>
                <input type="radio" checked={method === "upi"} onChange={() => setMethod("upi")} /> UPI
              </label>

              <label>
                <input type="radio" checked={method === "cod"} onChange={() => setMethod("cod")} /> COD
              </label>
            </div>

            {method === "card" && (
              <div className="pay-form">
                <input type="text" name="number" placeholder="Card Number" value={card.number} onChange={onCardChange} />
                <div className="row">
                  <input type="text" name="expiry" placeholder="MM/YY" value={card.expiry} onChange={onCardChange} />
                  <input type="password" name="cvv" placeholder="CVV" value={card.cvv} onChange={onCardChange} />
                </div>
                <input type="text" name="name" placeholder="Name on Card" value={card.name} onChange={onCardChange} />
              </div>
            )}

            {method === "upi" && (
              <div className="pay-form">
                <img src="/qr/default_upi_qr.png" alt="UPI QR" className="upi-qr" />
                <input
                  type="text"
                  placeholder="Enter test UPI Ref ID"
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                />
              </div>
            )}

            {method === "cod" && (
              <div className="cod-box">
                <h3>Cash on Delivery</h3>
                <p>You will pay during delivery.</p>
                <button className="pay-btn" onClick={() => navigate(`/feedback?orderId=${orderId}`)}>
                  Proceed to Feedback
                </button>
              </div>
            )}

            {method !== "cod" && (
              <button className="pay-btn" onClick={simulatePayment}>
                Pay ₹{amount}
              </button>
            )}
          </>
        )}

        {stage === "processing" && (
          <div className="processing">
            <div className="loader"></div>
            Processing your payment…
          </div>
        )}

        {stage === "result" && result && (
          <div className="result-box">
            <h2 className={result.status === "success" ? "success" : "failed"}>
              {result.status === "success" ? "Payment Successful" : "Payment Failed"}
            </h2>
            <p>{result.message}</p>

            <button className="pay-btn" onClick={() => navigate(`/order/${orderId}`)}>
              View Order
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
