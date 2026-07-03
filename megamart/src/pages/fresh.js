import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import "../styles/style.css";

const Fresh = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);

  // NEW: retailer selling price map
  const [retailerPrices, setRetailerPrices] = useState({});

  // NEW: wishlist
  const [wishlist, setWishlist] = useState([]);

  const [filters, setFilters] = useState({
    minPrice: "",
    maxPrice: "",
    inStock: false,
    sortBy: "relevance",
  });

  const handleFilterChange = (field, value) =>
    setFilters((prev) => ({ ...prev, [field]: value }));

  const resetFilters = () =>
    setFilters({
      minPrice: "",
      maxPrice: "",
      inStock: false,
      sortBy: "relevance",
    });

  // ---------------------------------------------------
  // LOAD PRODUCTS + RETAILER PRICE + CART + WISHLIST
  // ---------------------------------------------------
  const loadData = async () => {
    try {
      // Fresh products
      const { data: productData, error: prodErr } = await supabase
        .from("products")
        .select("*")
        .eq("category", "Fresh");

      if (prodErr) throw prodErr;

      const list = productData || [];
      setProducts(list);

      // Retailer selling price override
      const ids = list.map((p) => p.id);

      if (ids.length > 0) {
        const { data: rpData } = await supabase
          .from("retailer_products")
          .select("product_id, selling_price")
          .in("product_id", ids);

        const map = {};
        rpData?.forEach((r) => {
          if (r.selling_price != null) map[r.product_id] = r.selling_price;
        });

        setRetailerPrices(map);
      }

      // If not logged in, skip cart + wishlist
      if (!user) {
        setCartItems([]);
        setWishlist([]);
        return;
      }

      // Cart backend
      const cartRes = await fetch(
        `http://localhost:5000/cart/${user.id}`
      );
      const cartData = await cartRes.json();
      setCartItems(cartData || []);

      // Wishlist Supabase
      const { data: wishData } = await supabase
        .from("wishlist")
        .select("*")
        .eq("user_id", user.id);

      setWishlist(wishData || []);
    } catch (err) {
      console.error("Fresh load error:", err);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  // ---------------------------------------------------
  // FILTER + SORT
  // ---------------------------------------------------
  const filteredProducts = products
    .filter((p) => {
      const price = Number(retailerPrices[p.id] ?? p.price) || 0;

      if (filters.minPrice && price < Number(filters.minPrice)) return false;
      if (filters.maxPrice && price > Number(filters.maxPrice)) return false;
      if (filters.inStock && p.stock <= 0) return false;

      return true;
    })
    .sort((a, b) => {
      const priceA = Number(retailerPrices[a.id] ?? a.price) || 0;
      const priceB = Number(retailerPrices[b.id] ?? b.price) || 0;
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

  // ---------------------------------------------------
  // CART + WISHLIST TOOLS
  // ---------------------------------------------------
  const getQuantity = (productId) => {
    const item = cartItems.find((c) => c.product_id === productId);
    return item ? item.quantity : 0;
  };

  // WISHLIST
  const inWishlist = (id) =>
    wishlist.some((w) => w.product_id === id);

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

  // CART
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
    } catch {
      alert("Unable to update cart");
    }
  };

  const goToWholesale = (product) =>
    navigate(`/wholesale?product_id=${product.id}`);

  // ---------------------------------------------------
  // UI
  // ---------------------------------------------------
  return (
    <div className="product-page">
      <header>
        <h1>FRESH PRODUCTS</h1>
      </header>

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
            placeholder="e.g. 300"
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
          <p>Try adjusting your filters.</p>
          <button onClick={resetFilters}>Reset Filters</button>
        </div>
      )}

      <main className="product-grid">
        {filteredProducts.map((product) => {
          const qty = getQuantity(product.id);
          const isOut = product.stock <= 0;

          const filled = Math.floor(product.rating || 4);
          const empty = 5 - filled;

          const price =
            Number(retailerPrices[product.id] ?? product.price) || 0;

          return (
            <div
              key={product.id}
              className={`product-card ${isOut ? "out-of-stock" : ""}`}
            >
              {/* ❤️ WISHLIST BUTTON (same as Essentials) */}
              <button
                className={`wishlist-btn ${
                  inWishlist(product.id) ? "active" : ""
                }`}
                onClick={() => toggleWishlist(product.id)}
              >
                ♥
              </button>

              {/* CLICKABLE PRODUCT AREA */}
              <div
                className="product-click-area"
                onClick={() =>
                  isOut
                    ? goToWholesale(product)
                    : navigate(`/product/${product.id}`)
                }
                style={{ cursor: "pointer" }}
              >
                <img
                  src={`${process.env.REACT_APP_SERVER_URL}/images/${product.image}`}
                  alt={product.name}
                />
                <h2>{product.name}</h2>
              </div>

              {/* Rating */}
              <div className="rating-stars">
                {"★".repeat(filled)}
                {"☆".repeat(empty)}
              </div>

              {/* PRICE */}
              <p>₹{price.toFixed(2)}/-</p>

              {/* OUT OF STOCK */}
              {isOut ? (
                <>
                  <span className="out-of-stock-label">Out of Stock</span>
                  <button onClick={() => goToWholesale(product)}>
                    Buy Wholesale
                  </button>
                </>
              ) : (
                <>
                  {/* Quantity */}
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

                  {/* Wholesale at max */}
                  {qty >= product.stock && (
                    <button onClick={() => goToWholesale(product)}>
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

export default Fresh;

