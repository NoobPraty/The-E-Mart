import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import "../styles/style.css";

const StarRating = ({ rating = 4.5 }) => {
  const value = Number(rating) || 4.5;
  const full = Math.floor(value);
  const hasHalf = value - full >= 0.5;
  const empty = 5 - full - (hasHalf ? 1 : 0);

  const stars = [];
  for (let i = 0; i < full; i++) stars.push("full");
  if (hasHalf) stars.push("half");
  for (let i = 0; i < empty; i++) stars.push("empty");

  return (
    <div className="rating-row">
      {stars.map((t, idx) => (
        <span key={idx} className={`star ${t}`}>
          ★
        </span>
      ))}
    </div>
  );
};

const Wishlist = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const serverUrl = process.env.REACT_APP_SERVER_URL;

  useEffect(() => {
    if (!user) return;
    const loadWishlist = async () => {
      try {
        const { data, error } = await supabase
          .from("wishlist")
          .select(
            `
            product_id,
            products (*)
          `
          )
          .eq("user_id", user.id);

        if (error) throw error;

        const mapped =
          data
            ?.map((row) => row.products)
            .filter(Boolean) || [];

        setItems(mapped);
      } catch (err) {
        console.error("Wishlist load error:", err);
      }
    };

    loadWishlist();
  }, [user]);

  const removeFromWishlist = async (productId) => {
    if (!user) return navigate("/login");
    try {
      await supabase
        .from("wishlist")
        .delete()
        .eq("user_id", user.id)
        .eq("product_id", productId);

      setItems((prev) => prev.filter((p) => p.id !== productId));
    } catch (err) {
      console.error("Remove wishlist error:", err);
    }
  };

  if (!user) {
    return (
      <div className="product-page" style={{ padding: 40 }}>
        <h1>Wishlist</h1>
        <p>You need to log in to view your wishlist.</p>
        <button onClick={() => navigate("/login")}>Go to Login</button>
      </div>
    );
  }

  return (
    <div className="product-page">
      <header>
        <h1>Your Wishlist</h1>
      </header>

      {items.length === 0 ? (
        <p style={{ padding: 20 }}>No items in wishlist yet.</p>
      ) : (
        <main className="product-grid">
          {items.map((product) => (
            <div key={product.id} className="product-card">
              <button
                className="wishlist-btn active"
                onClick={() => removeFromWishlist(product.id)}
              >
                ♥
              </button>

              <img
                src={`${process.env.REACT_APP_SERVER_URL}/images/${product.image}`}
                alt={product.name}
              />

              <h2>{product.name}</h2>
              <p className="price">₹{Number(product.price).toFixed(2)}/-</p>
              <StarRating rating={product.rating ?? 4.5} />

              <button
                className="go-to-cart-btn"
                style={{ marginTop: "8px" }}
                onClick={() => {
                  // send them to the right category page
                  const cat = (product.category || "").toLowerCase();
                  const routeMap = {
                    dairy: "/dairy",
                    snacks: "/snacks",
                    fresh: "/fresh",
                    cleaning: "/cleaning",
                    essentials: "/ess",
                    "food & essentials": "/ess",
                    "health & beauty": "/hb",
                  };
                  navigate(routeMap[cat] || "/");
                }}
              >
                View in Category
              </button>
            </div>
          ))}
        </main>
      )}
    </div>
  );
};

export default Wishlist;
