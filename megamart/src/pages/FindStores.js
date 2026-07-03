import React, { useState } from "react";
import { getCoordinates, getNearbyStores } from "./GooglePlaces";


function FindStores() {
  const [location, setLocation] = useState("");
  const [stores, setStores] = useState([]);

  const searchStores = async () => {
    if (!location.trim()) return;

    const coords = await getCoordinates(location);
    if (!coords) {
      alert("Location not found!");
      return;
    }

    const results = await getNearbyStores(coords.lat, coords.lng);
    setStores(results);
  };

  return (
    <div style={{ textAlign: "center", padding: "30px" }}>
      <h2>FIND NEARBY STORES</h2>

      <input
        type="text"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="Enter location..."
        style={{
          padding: "12px",
          width: "60%",
          borderRadius: "14px",
          border: "1px solid #ccc",
        }}
      />

      <button
        onClick={searchStores}
        style={{
          marginLeft: "10px",
          padding: "12px 18px",
          borderRadius: "10px",
          background: "#4CAF50",
          color: "#fff",
          border: "none",
        }}
      >
        Search
      </button>

      <div style={{ marginTop: "30px" }}>
        {stores.map((store, i) => (
          <div
            key={i}
            style={{
              background: "white",
              margin: "10px auto",
              padding: "15px",
              width: "60%",
              borderRadius: "12px",
              boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
              textAlign: "left",
            }}
          >
            <h3>{store.name}</h3>
            <p>{store.vicinity}</p>
            {store.rating && <p>⭐ {store.rating}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default FindStores;
