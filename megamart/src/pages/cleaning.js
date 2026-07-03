import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../styles/style.css";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

const Cleaning = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [retailerItems, setRetailerItems] = useState([]);

  // ---------------- FILTER STATE ----------------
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
    setFilters({ minPrice: "", maxPrice: "", inStock: false, sortBy: "relevance" });

  // -------------------------------------------------------
  // LOAD PRODUCTS + RETAILER PRICES + CART + WISHLIST
  // -------------------------------------------------------
  const loadData = async () => {
    try {
      // Cleaning products
      const { data: productData, error: prodErr } = await supabase
        .from("products")
        .select("*")
        .eq("category", "Cleaning");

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

      // Retailer Items (pricing override)
      const { data: rData } = await supabase
        .from("retailer_products")
        .select("*")
        .eq("retailer_id", user.id);

      setRetailerItems(rData || []);
    } catch (err) {
      console.error("Cleaning load error:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // -------------------------------------------------------
  // RETAILER PRICE LOGIC
  // -------------------------------------------------------
  const getDisplayPrice = (productId, basePrice) => {
    const retailRow = retailerItems.find((x) => x.product_id === productId);

    if (retailRow) {
      if (retailRow.selling_price) return Number(retailRow.selling_price);
      if (retailRow.price) return Number(retailRow.price);
    }
    return Number(basePrice);
  };

  // -------------------------------------------------------
  // FILTERED PRODUCTS WITH RETAILER PRICE
  // -------------------------------------------------------
  const filteredProducts = products
    .map((p) => ({
      ...p,
      displayPrice: getDisplayPrice(p.id, p.price),
    }))
    .filter((p) => {
      const price = Number(p.displayPrice);

      if (filters.minPrice && price < Number(filters.minPrice)) return false;
      if (filters.maxPrice && price > Number(filters.maxPrice)) return false;
      if (filters.inStock && p.stock <= 0) return false;

      return true;
    })
    .sort((a, b) => {
      const priceA = a.displayPrice;
      const priceB = b.displayPrice;

      switch (filters.sortBy) {
        case "price_asc":
          return priceA - priceB;
        case "price_desc":
          return priceB - priceA;
        case "rating_desc":
          return (b.rating || 0) - (a.rating || 0);
        default:
          return 0;
      }
    });

  // -------------------------------------------------------
  // CART QUANTITY
  // -------------------------------------------------------
  const getQuantity = (productId) =>
    cartItems.find((c) => c.product_id === productId)?.quantity || 0;

  // -------------------------------------------------------
  // WISHLIST
  // -------------------------------------------------------
  const inWishlist = (id) => wishlist.some((w) => w.product_id === id);

  const toggleWishlist = async (product) => {
    if (!user) return navigate("/login");

    try {
      if (inWishlist(product.id)) {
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

  // -------------------------------------------------------
  // CART UPDATE
  // -------------------------------------------------------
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

  const goWholesale = (product) => {
    navigate(`/wholesale?product_id=${product.id}`);
  };

  // -------------------------------------------------------
  // UI
  // -------------------------------------------------------
  return (
    <div className="product-page">
      <header>
        <h1>CLEANING PRODUCTS</h1>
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
              onChange={(e) => handleFilterChange("inStock", e.target.checked)}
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
            <option value="price_asc">Price: Low → High</option>
            <option value="price_desc">Price: High → Low</option>
            <option value="rating_desc">Rating: High → Low</option>
          </select>
        </div>

        <div className="filter-item">
          <button className="reset-filters-btn" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>
      </section>

      {filteredProducts.length === 0 && (
        <div className="no-results-box">
          <h2>No Results Found</h2>
          <button onClick={resetFilters}>Reset Filters</button>
        </div>
      )}

      <main className="product-grid">
        {filteredProducts.map((p) => {
          const qty = getQuantity(p.id);
          const isOut = p.stock <= 0;

          const filled = Math.floor(p.rating || 4);
          const empty = 5 - filled;

          return (
            <div
              className={`product-card ${isOut ? "out-of-stock" : ""}`}
              key={p.id}
            >
              {/* WISHLIST ICON */}
              <button
                className={`wishlist-btn ${inWishlist(p.id) ? "active" : ""}`}
                onClick={() => toggleWishlist(p)}
              >
                ♥
              </button>

              {/* CLICKABLE AREA */}
              <div
                className="product-click-area"
                onClick={() => navigate(`/product/${p.id}`)}
              >
                <img
                  src={`${process.env.REACT_APP_SERVER_URL}/images/${p.image}`}
                  alt={p.name}
                />
                <h2>{p.name}</h2>
              </div>

              {/* ⭐ YELLOW RATING STARS */}
              <div className="rating-stars" style={{ color: "#FFD700" }}>
                {"★".repeat(filled)}
                {"☆".repeat(empty)}
              </div>

              {/* PRICE WITH RETAILER LOGIC */}
              <p>₹{Number(p.displayPrice).toFixed(2)}/-</p>

              {/* OUT OF STOCK */}
              {isOut ? (
                <button className="wholesale-btn" onClick={() => goWholesale(p)}>
                  Buy Wholesale
                </button>
              ) : (
                <>
                  {/* QUANTITY CONTROLS */}
                  <div className="quantity">
                    <button onClick={() => updateCart(p, -1)} disabled={qty === 0}>
                      -
                    </button>

                    <span>{qty}</span>

                    <button
                      onClick={() => updateCart(p, 1)}
                      disabled={qty >= p.stock}
                    >
                      +
                    </button>
                  </div>

                  {qty >= p.stock && (
                    <button
                      className="wholesale-btn"
                      onClick={() => goWholesale(p)}
                      style={{ width: "100%", marginTop: "8px" }}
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

export default Cleaning;
