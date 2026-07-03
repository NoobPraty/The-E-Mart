import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import "../styles/style.css";

const Essentials = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [retailerItems, setRetailerItems] = useState([]); // NEW

  const [filters, setFilters] = useState({
    minPrice: "",
    maxPrice: "",
    inStock: false,
    sortBy: "relevance",
  });

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const resetFilters = () => {
    setFilters({
      minPrice: "",
      maxPrice: "",
      inStock: false,
      sortBy: "relevance",
    });
  };

  // ----------------------------------------------------------
  // LOAD PRODUCTS + RETAILER PRICE + CART + WISHLIST
  // ----------------------------------------------------------
  const loadData = async () => {
    try {
      const { data: productData, error: prodErr } = await supabase
        .from("products")
        .select("*")
        .eq("category", "Essentials");

      if (prodErr) throw prodErr;

      setProducts(productData || []);

      if (!user) {
        setCartItems([]);
        setWishlist([]);
        setRetailerItems([]);
        return;
      }

      // Cart
      const cartRes = await fetch(`http://localhost:5000/cart/${user.id}`);
      const cartData = await cartRes.json();
      setCartItems(cartData || []);

      // Wishlist
      const { data: wishData } = await supabase
        .from("wishlist")
        .select("*")
        .eq("user_id", user.id);
      setWishlist(wishData || []);

      // Retailer-specific inventory & price
      const { data: rData } = await supabase
        .from("retailer_products")
        .select("*")
        .eq("retailer_id", user.id);
      setRetailerItems(rData || []);
    } catch (err) {
      console.error("Essentials load error:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // ----------------------------------------------------------
  // GET RETAILER DISPLAY PRICE
  // ----------------------------------------------------------
  const getDisplayPrice = (productId, basePrice) => {
    const r = retailerItems.find((x) => x.product_id === productId);

    if (r) {
      if (r.selling_price) return Number(r.selling_price);
      if (r.price) return Number(r.price);
    }

    return Number(basePrice);
  };

  // ----------------------------------------------------------
  // FILTER + SORT (with retailer price applied)
  // ----------------------------------------------------------
  const filteredProducts = products
    .map((p) => ({
      ...p,
      displayPrice: getDisplayPrice(p.id, p.price),
    }))
    .filter((product) => {
      const price = Number(product.displayPrice);

      if (filters.minPrice && price < Number(filters.minPrice)) return false;
      if (filters.maxPrice && price > Number(filters.maxPrice)) return false;

      if (filters.inStock && product.stock <= 0) return false;

      return true;
    })
    .sort((a, b) => {
      const priceA = Number(a.displayPrice);
      const priceB = Number(b.displayPrice);
      const ratingA = Number(a.rating) || 0;
      const ratingB = Number(b.rating) || 0;

      switch (filters.sortBy) {
        case "price_asc":
          return priceA - priceB;
        case "price_desc":
          return priceB - priceA;
        case "rating_desc":
          return ratingB - ratingA;
        default:
          return 0;
      }
    });

  // ----------------------------------------------------------
  // CART QUANTITY
  // ----------------------------------------------------------
  const getQuantity = (productId) => {
    const item = cartItems.find((i) => i.product_id === productId);
    return item ? item.quantity : 0;
  };

  // ----------------------------------------------------------
  // WISHLIST
  // ----------------------------------------------------------
  const inWishlist = (id) => wishlist.some((w) => w.product_id === id);

  const toggleWishlist = async (productId) => {
    if (!user) return navigate("/login");

    if (inWishlist(productId)) {
      await supabase
        .from("wishlist")
        .delete()
        .eq("user_id", user.id)
        .eq("product_id", productId);
    } else {
      await supabase.from("wishlist").insert({
        user_id: user.id,
        product_id: productId,
      });
    }

    loadData();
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

  // ----------------------------------------------------------
  // UI
  // ----------------------------------------------------------
  return (
    <div className="product-page">
      <header>
        <h1>FOOD & ESSENTIALS</h1>
      </header>

      {/* ---------------- SMART FILTER UI ---------------- */}
      <section className="filters-bar">
        <div className="filter-item">
          <label>Min Price</label>
          <input
            type="number"
            value={filters.minPrice}
            onChange={(e) => handleFilterChange("minPrice", e.target.value)}
            placeholder="e.g. 20"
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
            <option value="price_asc">Price: Low</option>
            <option value="price_desc">Price: High</option>
            <option value="rating_desc">Rating: High</option>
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
          <p>Try adjusting your filters.</p>
          <button onClick={resetFilters}>Reset Filters</button>
        </div>
      )}

      {/* ---------------- PRODUCT GRID ---------------- */}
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
              {/* Wishlist */}
              <button
                className={`wishlist-btn ${
                  inWishlist(product.id) ? "active" : ""
                }`}
                onClick={() => toggleWishlist(product.id)}
              >
                ♥
              </button>

              {/* Product Clickable */}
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

              {/* Rating */}
              <div className="rating-stars" style={{ color: "#FFD700" }}>
                {"★".repeat(filled)}
                {"☆".repeat(empty)}
              </div>

              {/* RETAILER PRICE */}
              <p>₹{Number(product.displayPrice).toFixed(2)}/-</p>

              {/* Out of Stock */}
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
                  {/* Quantity Controls */}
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

                  {/* Wholesale Button */}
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

      {/* CART BUTTON */}
      <div className="go-to-cart-container">
        <button className="go-to-cart-btn" onClick={() => navigate("/cart")}>
          🛒 Go to Cart
        </button>
      </div>
    </div>
  );
};

export default Essentials;
