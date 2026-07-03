import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import "../styles/style.css";

const Dairy = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [wishlist, setWishlist] = useState([]);

  const [filters, setFilters] = useState({
    minPrice: "",
    maxPrice: "",
    inStock: false,
    sortBy: "relevance",
  });

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const resetFilters = () =>
    setFilters({
      minPrice: "",
      maxPrice: "",
      inStock: false,
      sortBy: "relevance",
    });

  // ----------------------------------------------------------
  // LOAD PRODUCTS + CART + WISHLIST
  // ----------------------------------------------------------
  const loadData = async () => {
    try {
      const { data: productData, error: prodErr } = await supabase
        .from("products")
        .select("*")
        .eq("category", "Dairy");

      if (prodErr) throw prodErr;
      setProducts(productData || []);

      if (!user) {
        setCartItems([]);
        setWishlist([]);
        return;
      }

      const cartRes = await fetch(`http://localhost:5000/cart/${user.id}`);
      const cartData = await cartRes.json();
      setCartItems(cartData || []);

      const { data: wishData } = await supabase
        .from("wishlist")
        .select("*")
        .eq("user_id", user.id);

      setWishlist(wishData || []);
    } catch (err) {
      console.error("Dairy load error:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // ----------------------------------------------------------
  // FILTERED + SORTED PRODUCTS
  // ----------------------------------------------------------
  const filteredProducts = products
    .filter((p) => {
      const price = Number(p.price) || 0;

      if (filters.minPrice && price < Number(filters.minPrice)) return false;
      if (filters.maxPrice && price > Number(filters.maxPrice)) return false;
      if (filters.inStock && p.stock <= 0) return false;

      return true;
    })
    .sort((a, b) => {
      switch (filters.sortBy) {
        case "price_asc":
          return a.price - b.price;
        case "price_desc":
          return b.price - a.price;
        case "rating_desc":
          return (b.rating || 0) - (a.rating || 0);
        default:
          return 0;
      }
    });

  // ----------------------------------------------------------
  // GET QUANTITY
  // ----------------------------------------------------------
  const getQuantity = (productId) => {
    const item = cartItems.find((c) => c.product_id === productId);
    return item ? item.quantity : 0;
  };

  // ----------------------------------------------------------
  // WISHLIST
  // ----------------------------------------------------------
  const isInWishlist = (id) => wishlist.some((w) => w.product_id === id);

  const toggleWishlist = async (product) => {
    if (!user) return navigate("/login");

    try {
      if (isInWishlist(product.id)) {
        await supabase
          .from("wishlist")
          .delete()
          .eq("user_id", user.id)
          .eq("product_id", product.id);
      } else {
        await supabase.from("wishlist").insert({
          user_id: user.id,
          product_id: product.id,
        });
      }
      loadData();
    } catch (err) {
      console.error("Wishlist toggle error:", err);
    }
  };

  // ----------------------------------------------------------
  // CART UPDATE
  // ----------------------------------------------------------
  const updateCart = async (product, delta) => {
    if (!user) return navigate("/login");

    try {
      const res = await fetch("http://localhost:5000/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.id,
          product_id: product.id,
          quantity: delta,
        }),
      });

      const data = await res.json();
      if (data.error) return alert(data.error);

      loadData();
    } catch (err) {
      console.error("Cart update error:", err);
    }
  };

  const goToWholesale = (product) => {
    navigate(`/wholesale?product_id=${product.id}`);
  };

  return (
    <div className="product-page">
      <header>
        <h1>DAIRY PRODUCTS</h1>
      </header>

      {/* FILTER BAR */}
      <section className="filters-bar">
        <div className="filter-item">
          <label>Min Price</label>
          <input
            type="number"
            value={filters.minPrice}
            onChange={(e) => handleFilterChange("minPrice", e.target.value)}
            placeholder="e.g. 50"
          />
        </div>

        <div className="filter-item">
          <label>Max Price</label>
          <input
            type="number"
            value={filters.maxPrice}
            onChange={(e) => handleFilterChange("maxPrice", e.target.value)}
            placeholder="e.g. 500"
          />
        </div>

        <div className="filter-item checkbox-filter">
          <label>
            <input
              type="checkbox"
              checked={filters.inStock}
              onChange={(e) =>
                handleFilterChange("inStock", e.target.checked)
              }
            />
            Only In Stock
          </label>
        </div>

        <div className="filter-item">
          <label>Sort by</label>
          <select
            value={filters.sortBy}
            onChange={(e) => handleFilterChange("sortBy", e.target.value)}
          >
            <option value="relevance">Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating_desc">Rating: High to Low</option>
          </select>
        </div>

        <div className="filter-item">
          <button className="reset-filters-btn" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>
      </section>

      {/* NO RESULTS */}
      {filteredProducts.length === 0 && (
        <div className="no-results-box">
          <h2>No Results Found</h2>
          <button onClick={resetFilters}>Reset Filters</button>
        </div>
      )}

      <main className="product-grid">
        {filteredProducts.map((product) => {
          const qty = getQuantity(product.id);
          const isOut = product.stock <= 0;

          const filled = Math.floor(product.rating || 4);
          const empty = 5 - filled;

          return (
            <div
              key={product.id}
              className={`product-card ${isOut ? "out-of-stock" : ""}`}
            >
              <button
                className={`wishlist-btn ${
                  isInWishlist(product.id) ? "active" : ""
                }`}
                onClick={() => toggleWishlist(product)}
              >
                ♥
              </button>

              <div
                className="product-click-area"
                onClick={() => navigate(`/product/${product.id}`)}
              >
                <img
                  src={`${process.env.REACT_APP_SERVER_URL}/images/${product.image}`}
                  alt={product.name}
                />
                <h2>{product.name}</h2>
              </div>

              {/* YELLOW RATING STARS */}
              <div className="rating-stars" style={{ color: "#FFD700" }}>
                {"★".repeat(filled)}
                {"☆".repeat(empty)}
              </div>

              <p>₹{Number(product.price).toFixed(2)}/-</p>

              {isOut ? (
                <>
                  <span className="out-of-stock-label">Out of Stock</span>
                  <button
                    className="wholesale-btn"
                    onClick={() => goToWholesale(product)}
                  >
                    Buy Wholesale
                  </button>
                </>
              ) : (
                <>
                  <div className="quantity">
                    <button
                      onClick={() => updateCart(product, -1)}
                      disabled={qty === 0}
                    >
                      -
                    </button>

                    <span>{qty}</span>

                    <button
                      onClick={() => updateCart(product, 1)}
                      disabled={qty >= product.stock}
                    >
                      +
                    </button>
                  </div>

                  {qty >= product.stock && (
                    <button
                      className="wholesale-btn"
                      style={{ width: "100%", marginTop: "8px" }}
                      onClick={() => goToWholesale(product)}
                    >
                      Buy Wholesale
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
      </main>

      <div className="go-to-cart-container">
        <button className="go-to-cart-btn" onClick={() => navigate("/cart")}>
          🛒 Go to Cart
        </button>
      </div>
    </div>
  );
};

export default Dairy;

