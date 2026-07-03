// src/pages/Cart.jsx
import React, { useEffect, useState } from "react";
import "../styles/cart.css";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

function Cart() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [cartItems, setCartItems] = useState([]);
  const [recommended, setRecommended] = useState([]);

  const serverUrl = process.env.REACT_APP_SERVER_URL;

  // Redirect if not logged in
  useEffect(() => {
    if (!user) navigate("/login");
  }, [user, navigate]);

  // ---------------- LOAD CART + RECOMMENDATIONS ----------------
  const fetchCart = async () => {
    if (!user) return;

    const { data: cartData, error: cartErr } = await supabase
      .from("cart")
      .select("id, product_id, quantity, wholesale_price, wholesaler_id, products(*)")
      .eq("user_id", user.id);

    if (cartErr) {
      console.error("Cart fetch error:", cartErr);
      return;
    }

    const formatted = (cartData || []).map((item) => {
      const basePrice = Number(item.products?.price || 0);
      const wholesalePrice =
        item.wholesale_price != null ? Number(item.wholesale_price) : null;

      return {
        cart_id: item.id,
        product_id: item.product_id,
        name: item.products?.name,
        // ✅ Use wholesale price if set, otherwise retail price
        price: wholesalePrice != null ? wholesalePrice : basePrice,
        retail_price: basePrice,
        wholesale_price: wholesalePrice,
        image: item.products?.image,
        stock: item.products?.stock ?? 0,
        category: item.products?.category || "",
        quantity: item.quantity,
      };
    });

    setCartItems(formatted);

    // ---- Fetch recommendations ----
    const categories = [
      ...new Set(
        formatted
          .map((i) => i.category)
          .filter((c) => typeof c === "string" && c.trim() !== "")
      ),
    ];

    if (categories.length === 0) {
      setRecommended([]);
      return;
    }

    const idsInCart = formatted.map((i) => i.product_id);

    let recQuery = supabase
      .from("products")
      .select("*")
      .in("category", categories)
      .limit(12);

    // ✅ Correct Supabase NOT IN syntax
    if (idsInCart.length > 0) {
      recQuery = recQuery.not("id", "in", `(${idsInCart.join(",")})`);
    }

    const { data: recData, error: recErr } = await recQuery;

    if (recErr) {
      console.error("Recommendation fetch error:", recErr);
      setRecommended([]);
      return;
    }

    setRecommended(recData || []);
  };

  useEffect(() => {
    fetchCart();
  }, [user]);

  // ---------------- CART QUANTITY HANDLERS ----------------
  const handleAdd = async (item) => {
    await supabase
      .from("cart")
      .update({ quantity: item.quantity + 1 })
      .eq("id", item.cart_id);

    fetchCart();
  };

  const handleRemove = async (item) => {
    if (item.quantity <= 1) {
      await supabase.from("cart").delete().eq("id", item.cart_id);
    } else {
      await supabase
        .from("cart")
        .update({ quantity: item.quantity - 1 })
        .eq("id", item.cart_id);
    }

    fetchCart();
  };

  // ---------------- ADD RECOMMENDED ITEM ----------------
  const handleAddRecommended = async (product) => {
    if (!user) return navigate("/login");

    const existing = cartItems.find((c) => c.product_id === product.id);

    if (existing) {
      await supabase
        .from("cart")
        .update({ quantity: existing.quantity + 1 })
        .eq("id", existing.cart_id);
    } else {
      // This is a normal retail add (no wholesale fields)
      await supabase.from("cart").insert({
        user_id: user.id,
        product_id: product.id,
        quantity: 1,
      });
    }

    fetchCart();
  };

  // ---------------- BILLING ----------------
  const DELIVERY_FEE = 25;
  const PLATFORM_FEE = 2;
  const DISCOUNT = 10;

  const itemTotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const toPay = itemTotal + DELIVERY_FEE + PLATFORM_FEE - DISCOUNT;

  return (
    <div className="cart-page">
      <header>My Cart</header>

      <div className="cart-container">
        {cartItems.length === 0 ? (
          <p style={{ textAlign: "center" }}>Your cart is empty 🛒</p>
        ) : (
          cartItems.map((item) => (
            <div className="cart-item" key={item.cart_id}>
              <img
                src={`${serverUrl}/images/${item.image}`}
                alt={item.name}
              />

              <div className="item-info">
                <h3>{item.name}</h3>
              </div>

              <div className="item-right">
                <div className="quantity-control">
                  <button className="qty-btn" onClick={() => handleRemove(item)}>
                    –
                  </button>

                  <span className="quantity">{item.quantity}</span>

                  <button
                    className="qty-btn"
                    onClick={() => handleAdd(item)}
                    disabled={item.quantity >= item.stock}
                  >
                    +
                  </button>
                </div>

                {/* ✅ Uses item.price (retail or wholesale depending on cart row) */}
                <span className="price">₹{item.price * item.quantity}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {cartItems.length > 0 && (
        <>
          <div className="bill-summary">
            <div className="bill-row">
              <span>Item Total</span>
              <span>₹{itemTotal}</span>
            </div>
            <div className="bill-row">
              <span>Delivery Fee</span>
              <span>₹{DELIVERY_FEE}</span>
            </div>
            <div className="bill-row">
              <span>Platform Fee</span>
              <span>₹{PLATFORM_FEE}</span>
            </div>
            <div className="bill-row">
              <span>Discount</span>
              <span>-₹{DISCOUNT}</span>
            </div>

            <div className="bill-row total">
              <span>To Pay</span>
              <span>₹{toPay}</span>
            </div>
          </div>

          {/* ---------- RECOMMENDATIONS SECTION ---------- */}
          {recommended.length > 0 && (
            <section className="cart-recommendations">
              <h2>Recommended for you</h2>
              <div className="rec-scroll">
                {recommended.map((rec) => (
                  <div className="rec-card" key={rec.id}>
                    <img
                      src={`${serverUrl}/images/${rec.image}`}
                      alt={rec.name}
                    />
                    <h4>{rec.name}</h4>
                    <p>₹{Number(rec.price).toFixed(2)}/-</p>

                    <button
                      className="rec-add-btn"
                      onClick={() => handleAddRecommended(rec)}
                      disabled={rec.stock <= 0}
                    >
                      {rec.stock <= 0 ? "Out of stock" : "Add to Cart"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <footer className="cart-footer">
            <button
              className="checkout-btn"
              onClick={() => navigate("/checkout")}
            >
              Proceed to Checkout
            </button>
          </footer>
        </>
      )}
    </div>
  );
}

export default Cart;