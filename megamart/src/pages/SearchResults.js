import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "../styles/style.css";

function useQuery() {
  return new URLSearchParams(useLocation().search);
}

function SearchResults() {
  const q = useQuery().get("q") || "";
  const navigate = useNavigate();
  const [results, setResults] = useState([]);

  useEffect(() => {
    if (!q) return;

    fetch(`http://localhost:5000/search?q=${q}`)
      .then((res) => res.json())
      .then((data) => setResults(data));
  }, [q]);

  return (
    <div className="product-page">
      <header>
        <h1>Search: "{q}"</h1>
      </header>

      <main className="product-grid">
        {results.length === 0 ? (
          <p>No products found</p>
        ) : (
          results.map((product) => (
            <div className="product-card" key={product.id}>
              <img
                src={`http://localhost:5000${product.image}`}
                alt={product.name}
              />
              <h2>{product.name}</h2>
              <p>₹{product.price}</p>
            </div>
          ))
        )}
      </main>

      <div className="go-to-cart-container">
        <button className="go-to-cart-btn" onClick={() => navigate("/cart")}>
          🛒 Go to Cart
        </button>
      </div>
    </div>
  );
}

export default SearchResults;
