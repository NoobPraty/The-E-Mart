// src/pages/Stores.jsx
import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

const API = "http://localhost:5000";

function useQuery() {
  return new URLSearchParams(useLocation().search);
}

export default function Stores() {
  const query = useQuery();
  const locationQuery = query.get("location") || "";
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);

  // fetch stores based on location
  useEffect(() => {
    async function fetchStores() {
      try {
        setLoading(true);
        const res = await fetch(`${API}/stores/search?location=${locationQuery}`);
        const data = await res.json();
        setStores(data);
      } catch (err) {
        console.error("Error loading stores:", err);
      } finally {
        setLoading(false);
      }
    }

    if (locationQuery.trim() !== "") {
      fetchStores();
    } else {
      // default → load all stores
      (async () => {
        try {
          const res = await fetch(`${API}/stores`);
          const data = await res.json();
          setStores(data);
        } catch (e) {
          console.error("Error:", e);
        } finally {
          setLoading(false);
        }
      })();
    }
  }, [locationQuery]);

  return (
    <div style={{ padding: 20 }}>
      <h1>Nearby Stores</h1>

      {loading && <p>Loading stores…</p>}

      {!loading && stores.length === 0 && (
        <p>No stores found for "{locationQuery}".</p>
      )}

      <ul style={{ listStyle: "none", padding: 0 }}>
        {stores.map((store) => (
          <li
            key={store.id}
            style={{
              border: "1px solid #eee",
              padding: 12,
              marginBottom: 12,
              borderRadius: 10,
            }}
          >
            <h3 style={{ marginBottom: 6 }}>{store.name}</h3>
            <p style={{ margin: 0 }}>
              <strong>Location:</strong> {store.location}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Contact:</strong> {store.contact}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}