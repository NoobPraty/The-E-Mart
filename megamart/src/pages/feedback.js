// src/pages/Feedback.jsx
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

export default function FeedbackPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const params = new URLSearchParams(location.search);
  const orderId = params.get("orderId") || null;

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [recent, setRecent] = useState([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    loadRecent();
  }, []);

  const loadRecent = async () => {
    const { data, error } = await supabase
      .from("feedback")
      .select("id, rating, title, comment, created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    if (!error) setRecent(data || []);
  };

  const submit = async () => {
    if (!user) {
      alert("Please log in to submit feedback.");
      navigate("/login");
      return;
    }

    if (!rating || !comment.trim()) {
      alert("Please provide a rating and a comment.");
      return;
    }

    setSending(true);

    try {
      const { error: feedErr } = await supabase.from("feedback").insert([
        {
          product_id: null,
          user_id: user.id,
          rating,
          title,
          comment,
        },
      ]);

      if (feedErr) throw feedErr;

      if (orderId) {
        await supabase.from("order_tracking").insert([
          {
            order_id: Number(orderId),
            status: "feedback_received",
            message: `Customer left feedback (rating ${rating})`,
          },
        ]);
      }

      alert("Thanks! Your feedback has been recorded.");

      setTitle("");
      setComment("");
      setRating(5);
      loadRecent();

      if (orderId) navigate(`/order/${orderId}`);
      else navigate("/orders");
    } catch (err) {
      console.error("Feedback submit error:", err);
      alert("Failed to send feedback.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h2 style={{ marginTop: 0 }}>Tell us about your order</h2>

        {orderId && <div style={styles.orderNote}>Order #{orderId}</div>}

        <div style={styles.form}>
          <label style={styles.label}>
            Rating
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              style={styles.select}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <input
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            style={styles.input}
          />
          <textarea
            placeholder="Write your feedback..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={6}
            style={styles.textarea}
          />

          <div style={{ display: "flex", gap: 10 }}>
            <button
              onClick={submit}
              disabled={sending}
              style={styles.primaryBtn}
            >
              {sending ? "Sending…" : "Submit feedback"}
            </button>

            <button
              onClick={() =>
                orderId ? navigate(`/order/${orderId}`) : navigate("/orders")
              }
              style={styles.ghostBtn}
            >
              Skip
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 820, margin: "18px auto" }}>
        <h3 style={{ marginBottom: 8 }}>Recent feedback</h3>

        {recent.length === 0 ? (
          <div style={styles.card}>No reviews yet.</div>
        ) : (
          recent.map((r) => (
            <div key={r.id} style={styles.reviewCard}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <strong>{r.rating} ★</strong>{" "}
                  {r.title ? ` — ${r.title}` : ""}
                </div>
                <div style={{ color: "#666", fontSize: 12 }}>
                  {new Date(r.created_at).toLocaleString()}
                </div>
              </div>

              <div style={{ marginTop: 6 }}>{r.comment}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    padding: 20,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  },
  card: {
    width: "100%",
    maxWidth: 820,
    background: "#fff",
    padding: 18,
    borderRadius: 10,
    boxShadow: "0 6px 20px rgba(45,76,255,0.06)",
  },
  orderNote: {
    padding: 8,
    background: "#f2f6ff",
    borderRadius: 8,
    marginBottom: 12,
    color: "#1f4fff",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  label: { fontWeight: 600 },
  select: {
    padding: 8,
    borderRadius: 8,
    border: "1px solid #e6ecff",
    marginTop: 6,
  },
  input: {
    padding: 10,
    borderRadius: 8,
    border: "1px solid #e6ecff",
  },
  textarea: {
    padding: 10,
    borderRadius: 8,
    border: "1px solid #e6ecff",
  },
  primaryBtn: {
    padding: "10px 14px",
    background: "#2f59ff",
    color: "white",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
  },
  ghostBtn: {
    padding: "10px 14px",
    background: "transparent",
    color: "#2f59ff",
    borderRadius: 8,
    border: "1px solid #cfe0ff",
    cursor: "pointer",
  },
  reviewCard: {
    background: "#fff",
    padding: 12,
    borderRadius: 8,
    boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
    marginBottom: 10,
  },
};

