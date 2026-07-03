// src/pages/ProductPage.js
import React, { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import "../styles/style.css";

const StarRating = ({ rating = 0 }) => {
  const value = Number(rating);
  const full = Math.floor(value);
  const empty = 5 - full;

  return (
    <div className="rating-row">
      {[...Array(full)].map((_, i) => (
        <span key={"f" + i} className="star full">★</span>
      ))}
      {[...Array(empty)].map((_, i) => (
        <span key={"e" + i} className="star empty">★</span>
      ))}
    </div>
  );
};

const ProductPage = () => {
  const { id } = useParams();
  const productId = Number(id);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  // Wholesale mode query params
  const query = new URLSearchParams(location.search);
  const wholesaleMode = query.get("wholesale") === "1";
  const wholesalePrice = Number(query.get("price") || 0);
  const wholesaleMin = Number(query.get("min") || 0);
  const wholesaleStock = Number(query.get("stock") || 0);

  const [product, setProduct] = useState(null);
  const [loadingProduct, setLoadingProduct] = useState(true);

  const [cartQty, setCartQty] = useState(0);
  const [cartLoading, setCartLoading] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [avgRating, setAvgRating] = useState(0);

  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState("");
  const [revComment, setRevComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // LOAD PRODUCT + CART + REVIEWS
  useEffect(() => {
    const loadAll = async () => {
      setLoadingProduct(true);

      // PRODUCT
      const { data: prod } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId)
        .single();

      setProduct(prod);

      // CART
      if (user) {
        const res = await fetch(`http://localhost:5000/cart/${user.id}`);
        const cart = await res.json();
        const found = cart.find((c) => c.product_id === productId);
        setCartQty(found ? found.quantity : 0);
      }

      // REVIEWS
      const { data: revs } = await supabase
        .from("product_reviews")
        .select("*")
        .eq("product_id", productId)
        .order("created_at", { ascending: false });

      setReviews(revs || []);
      if (revs?.length > 0) {
        const sum = revs.reduce((a, r) => a + Number(r.rating), 0);
        setAvgRating(sum / revs.length);
      }

      setLoadingProduct(false);
    };

    loadAll();
  }, [productId, user]);

  if (loadingProduct || !product) return <p>Loading...</p>;

  const inStock = product.stock > 0;
  const price = Number(product.price);
  const mrp = price * 1.2;
  const discountPercent = Math.round(((mrp - price) / mrp) * 100);

  // CART HANDLERS
  const handleAddToCart = async () => {
    if (!user) return navigate("/login");

    setCartLoading(true);

    await fetch("http://localhost:5000/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: user.id,
        product_id: productId,
        quantity: 1,
      }),
    });

    setCartQty((p) => p + 1);
    setCartLoading(false);
  };

  const handleRemoveFromCart = async () => {
    if (!user) return navigate("/login");
    if (cartQty === 0) return;

    setCartLoading(true);

    await fetch("http://localhost:5000/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: user.id,
        product_id: productId,
        quantity: -1,
      }),
    });

    setCartQty((p) => (p > 0 ? p - 1 : 0));
    setCartLoading(false);
  };

  // SUBMIT REVIEW
  const submitReview = async (e) => {
    e.preventDefault();
    if (!user) return navigate("/login");

    setSubmitting(true);

    const { error } = await supabase.from("product_reviews").insert([
      {
        product_id: productId,
        user_id: user.id,
        rating: Number(revRating),
        title: revTitle || null,
        comment: revComment || null,
      },
    ]);

    if (error) {
      alert(error.message);
      setSubmitting(false);
      return;
    }

    // Reload reviews
    const { data } = await supabase
      .from("product_reviews")
      .select("*")
      .eq("product_id", productId)
      .order("created_at", { ascending: false });

    setReviews(data);
    const sum = data.reduce((a, r) => a + Number(r.rating), 0);
    setAvgRating(sum / data.length);

    setRevTitle("");
    setRevComment("");
    setRevRating(5);
    setSubmitting(false);
  };

  // WHOLESALE REDIRECT
  const goWholesale = () => {
    navigate(`/wholesale?product_id=${productId}`);
  };

  // UI
  return (
    <div className="product-detail-page">

      {/* BREADCRUMB */}
      <div className="product-detail-breadcrumb">
        <span onClick={() => navigate("/")}>Home</span>
        <span> / </span>
        <span onClick={() => navigate(`/${product.category.toLowerCase()}`)}>
          {product.category}
        </span>
        <span> / </span>
        <span className="current">{product.name}</span>
      </div>

      <div className="product-detail-main">

        {/* IMAGE */}
        <div className="product-detail-image-box">
          <img
            src={`${process.env.REACT_APP_SERVER_URL}/images/${product.image}`}
            alt={product.name}
          />
        </div>

        {/* INFO */}
        <div className="product-detail-info">
          <h1>{product.name}</h1>

          {/* Rating */}
          <div className="product-detail-rating-row">
            <StarRating rating={avgRating} />
            <span className="rating-count">
              {reviews.length > 0
                ? `${avgRating.toFixed(1)} • ${reviews.length} reviews`
                : "No reviews yet"}
            </span>
          </div>

          {/* PRICE BLOCK */}
          <div className="product-detail-price-block">
            <div className="price-row">
              <span className="current-price">₹{price.toFixed(2)}</span>
              <span className="mrp">₹{mrp.toFixed(2)}</span>
              <span className="discount">{discountPercent}% OFF</span>
            </div>
          </div>

          {/* WHOLESALE MODE BOX */}
          {wholesaleMode && (
            <div
              style={{
                background: "#fff7d1",
                border: "1px solid #ffe08a",
                padding: "14px",
                borderRadius: "8px",
                marginTop: "18px",
              }}
            >
              <h3 style={{ margin: "0 0 8px", color: "#d48b00" }}>
                🔥 Wholesale Price Available
              </h3>

              <p style={{ margin: "6px 0", fontSize: "1.2rem", fontWeight: "bold" }}>
                ₹{wholesalePrice.toFixed(2)} / unit
              </p>

              <p>Minimum Order: <b>{wholesaleMin}</b></p>
              <p>Wholesale Stock: <b>{wholesaleStock}</b></p>

              <button
                className="wholesale-btn"
                onClick={goWholesale}
                style={{ marginTop: 8, width: "100%" }}
              >
                Buy Wholesale
              </button>
            </div>
          )}

          {/* STOCK */}
          <div className="product-detail-stock">
            {inStock ? (
              <span className="in-stock">In Stock • {product.stock} left</span>
            ) : (
              <span className="out-stock">Out of stock</span>
            )}
          </div>

          {/* CART BLOCK */}
          <div className="product-detail-cart">
            <div className="qty-control">
              <button
                onClick={handleRemoveFromCart}
                disabled={cartQty === 0 || cartLoading}
              >
                −
              </button>

              <span>{cartQty}</span>

              <button
                onClick={handleAddToCart}
                disabled={cartLoading || cartQty >= product.stock}
              >
                +
              </button>
            </div>

            <button
              className="primary-add-btn"
              disabled={!inStock || cartLoading}
              onClick={handleAddToCart}
            >
              Add to Cart
            </button>
          </div>

          {/* BUY WHOLESALE WHEN LIMIT REACHED */}
          {cartQty >= product.stock && !wholesaleMode && (
            <button
              className="wholesale-btn"
              onClick={goWholesale}
              style={{ marginTop: 12 }}
            >
              Buy Wholesale
            </button>
          )}

          <button
            className="secondary-btn"
            onClick={() => navigate("/cart")}
            style={{ marginTop: 10 }}
          >
            Go to Cart
          </button>
        </div>
      </div>

      {/* REVIEWS */}
      <div className="product-detail-feedback">
        <h2>Customer Reviews</h2>

        {reviews.length === 0 && <p>No reviews yet.</p>}

        <div className="feedback-list">
          {reviews.map((rev) => (
            <div key={rev.id} className="feedback-card">
              <StarRating rating={rev.rating} />
              {rev.title && <h4>{rev.title}</h4>}
              {rev.comment && <p>{rev.comment}</p>}
            </div>
          ))}
        </div>

        <h3>Leave a Review</h3>
        <form className="feedback-form" onSubmit={submitReview}>
          <label>Rating</label>
          <select
            value={revRating}
            onChange={(e) => setRevRating(e.target.value)}
          >
            <option value={5}>5 - Excellent</option>
            <option value={4}>4 - Good</option>
            <option value={3}>3 - Average</option>
            <option value={2}>2 - Poor</option>
            <option value={1}>1 - Terrible</option>
          </select>

          <label>Title</label>
          <input
            type="text"
            value={revTitle}
            onChange={(e) => setRevTitle(e.target.value)}
            placeholder="Short headline (optional)"
          />

          <label>Comment</label>
          <textarea
            rows={3}
            value={revComment}
            onChange={(e) => setRevComment(e.target.value)}
            placeholder="Write your experience..."
          />

          <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit Review"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ProductPage;