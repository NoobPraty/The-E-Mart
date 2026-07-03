import React from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import "../styles/Home.css";

// Leaflet / OpenStreetMap imports
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Custom icon for stores
const storeIcon = new L.Icon({
  iconUrl: "https://cdn-icons-png.flaticon.com/512/684/684908.png",
  iconSize: [32, 32],
  iconAnchor: [16, 32],
});

// Helper to update map center when state changes
function ChangeView({ center, zoom }) {
  const map = useMap();
  React.useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  return null;
}

function Home() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Search bar state (product search)
  const [search, setSearch] = React.useState("");
  const [results, setResults] = React.useState([]);

  // Profile dropdown
  const [openProfile, setOpenProfile] = React.useState(false);

  React.useEffect(() => {
    const handler = (e) => {
      if (!e.target.closest(".profile-wrapper")) setOpenProfile(false);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, []);

  // PRODUCT SEARCH (backend /search)
  const handleSearch = async (e) => {
    const value = e.target.value;
    setSearch(value);

    if (!value.trim()) return setResults([]);

    try {
      const res = await fetch(
        `http://localhost:5000/search?q=${encodeURIComponent(value)}`
      );
      const data = await res.json();
      setResults(data);
    } catch (err) {
      console.error("Search error", err);
    }
  };

  // COUNTDOWN TIMER
  const [timeLeft, setTimeLeft] = React.useState({
    days: "--",
    hours: "--",
    mins: "--",
    secs: "--",
  });

  React.useEffect(() => {
    const target = new Date("2025-11-24T23:00:00");

    const tick = () => {
      const now = new Date();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, mins: 0, secs: 0 });
        return;
      }

      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
        mins: Math.floor((diff / (1000 * 60)) % 60),
        secs: Math.floor((diff / 1000) % 60),
      });
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  // CAROUSEL
  const IMAGES = [
    `${process.env.REACT_APP_SERVER_URL}/images/dairy.jpg`,
    `${process.env.REACT_APP_SERVER_URL}/images/fresh.jpg`,
    `${process.env.REACT_APP_SERVER_URL}/images/snacks.jpg`,
    `${process.env.REACT_APP_SERVER_URL}/images/ess.jpg`,
    `${process.env.REACT_APP_SERVER_URL}/images/cleaning.jpg`,
    `${process.env.REACT_APP_SERVER_URL}/images/hb.jpg`,
  ];

  const [slide, setSlide] = React.useState(0);

  const nextSlide = () => setSlide((prev) => (prev + 1) % IMAGES.length);
  const prevSlide = () =>
    setSlide((prev) => (prev - 1 + IMAGES.length) % IMAGES.length);

  React.useEffect(() => {
    const auto = setInterval(nextSlide, 3000);
    return () => clearInterval(auto);
  }, []);

  // ---------------- OPENSTREETMAP / LEAFLET STATE ----------------
  const [searchLocation, setSearchLocation] = React.useState("");
  const [mapCenter, setMapCenter] = React.useState([28.6139, 77.209]);
  const [stores, setStores] = React.useState([]);

  const [distanceKm, setDistanceKm] = React.useState(2);

  const locatePlace = async () => {
    if (!searchLocation.trim()) return;

    try {
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchLocation
        )}`
      );
      const geoData = await geoRes.json();

      if (!geoData || geoData.length === 0) {
        alert("Location not found!");
        return;
      }

      const lat = parseFloat(geoData[0].lat);
      const lon = parseFloat(geoData[0].lon);
      setMapCenter([lat, lon]);

      const query = `
        [out:json];
        (
          node["shop"="supermarket"](around:${distanceKm * 1000}, ${lat}, ${lon});
          node["shop"="grocery"](around:${distanceKm * 1000}, ${lat}, ${lon});
        );
        out;
      `;

      const overpassRes = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        body: query,
      });

      const overpassData = await overpassRes.json();

      const list =
        (overpassData.elements || []).map((el) => ({
          id: el.id,
          lat: el.lat,
          lon: el.lon,
          name: el.tags?.name || "Grocery Store",
          address:
            el.tags?.["addr:street"] ||
            el.tags?.["addr:full"] ||
            "Address not available",
        })) || [];

      setStores(list);
    } catch (err) {
      console.error("Location / Overpass error:", err);
      alert("Unable to fetch nearby stores right now.");
    }
  };

  return (
    <div className="home-page">
      {/* NAVBAR */}
      <nav>
        <div className="logo">MegaM</div>

        <div className="nav-links">
          <a href="/">Home</a>
          <a href="#categories">Shop</a>
          <a href="#offers">Deals</a>
          <a onClick={() => navigate("/wholesale")}>Wholesale</a>
          <a onClick={() => navigate("/retailer-login")}>Retailer</a>
          <a onClick={() => navigate("/wholesaler-login")}>Wholesaler</a>
        </div>

        <div className="nav-search">
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={handleSearch}
          />

          {results.length > 0 && (
            <div className="search-results">
              {results.map((item) => (
                <div
                  key={item.id}
                  className="search-result-item"
                  onClick={() => {
                    const cat = item.category.toLowerCase();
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
                    setSearch("");
                    setResults([]);
                  }}
                >
                  <img
                    src={`http://localhost:5000${item.image}`}
                    alt={item.name}
                  />
                  <span>{item.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="nav-right">
          {user ? (
            <>
              <span className="user-welcome">
                Hi, {user.user_metadata?.name || user.email}
              </span>

              <div className="profile-wrapper">
                <button
                  className="profile-icon"
                  onClick={() => setOpenProfile((p) => !p)}
                >
                  <i className="fa-regular fa-user"></i>
                </button>

                {openProfile && (
                  <div className="profile-dropdown">
                    <p onClick={() => navigate("/profile")}>👤 View Profile</p>
                    <p onClick={() => navigate("/orders")}>📦 My Orders</p>
                    <p onClick={() => navigate("/wishlist")}>❤ My Wishlist</p>
                  </div>
                )}
              </div>

              <button
                className="logout-btn"
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
              >
                Logout
              </button>
            </>
          ) : (
            <button className="login-btn" onClick={() => navigate("/login")}>
              Login
            </button>
          )}

          <button className="cart-icon" onClick={() => navigate("/cart")}>
            <i className="fa fa-shopping-cart"></i>
          </button>
        </div>
      </nav>

      {/* HERO */}
      <section className="hero">
        <div className="hero-text">
          <h1>FRESHNESS DELIVERED DAILY AT YOUR DOORSTEP</h1>
          <button onClick={() => navigate("/fresh")}>EXPLORE NOW</button>
        </div>

        <div className="hero-image">
          <img
            src={`${process.env.REACT_APP_SERVER_URL}/images/berry.jpeg`}
            alt="Fresh Berries"
          />
        </div>
      </section>

      {/* CATEGORIES */}
      <section id="categories" className="category-section">
        <h2>SHOP BY CATEGORY</h2>

        <div className="categories">
          <div className="category-card" onClick={() => navigate("/dairy")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/dairy.jpg`}
              alt="Dairy"
            />
            <p>DAIRY</p>
          </div>

          <div className="category-card" onClick={() => navigate("/fresh")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/fresh.jpg`}
              alt="Fresh"
            />
            <p>FRESH</p>
          </div>

          <div className="category-card" onClick={() => navigate("/snacks")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/snacks.jpg`}
              alt="Snacks"
            />
            <p>SNACKS</p>
          </div>

          <div className="category-card" onClick={() => navigate("/ess")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/ess.jpg`}
              alt="Ess"
            />
            <p>FOOD & ESSENTIALS</p>
          </div>
        </div>

        <div className="categories" style={{ justifyContent: "center" }}>
          <div className="category-card" onClick={() => navigate("/cleaning")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/cleaning.jpg`}
              alt="Cleaning"
            />
            <p>CLEANING</p>
          </div>

          <div className="category-card" onClick={() => navigate("/hb")}>
            <img
              src={`${process.env.REACT_APP_SERVER_URL}/images/hb.jpg`}
              alt="HB"
            />
            <p>HEALTH & BEAUTY</p>
          </div>
        </div>
      </section>

      {/* CAROUSEL & OFFER */}
      <section id="offers" className="offer-section">
        <div className="carousel-container">
          <button className="carousel-arrow left" onClick={prevSlide}>
            ❮
          </button>
          <img src={IMAGES[slide]} alt="Carousel" className="carousel-image" />
          <button className="carousel-arrow right" onClick={nextSlide}>
            ❯
          </button>

          <div className="carousel-dots">
            {IMAGES.map((_, i) => (
              <div
                key={i}
                className={`dot ${slide === i ? "active" : ""}`}
                onClick={() => setSlide(i)}
              ></div>
            ))}
          </div>
        </div>

        <div className="offer-details">
          <h2>EXCLUSIVE OFFER</h2>
          <p>ENJOY UP TO 30% OFF ON CART VALUE ABOVE ₹299</p>

          <div className="timer">
            <div>
              <h3>{timeLeft.days}</h3>
              <p>DAYS</p>
            </div>
            <div>
              <h3>{timeLeft.hours}</h3>
              <p>HRS</p>
            </div>
            <div>
              <h3>{timeLeft.mins}</h3>
              <p>MINS</p>
            </div>
            <div>
              <h3>{timeLeft.secs}</h3>
              <p>SECS</p>
            </div>
          </div>

          <button onClick={() => navigate("/offers")}>SHOP NOW</button>
        </div>
      </section>

      {/* ====================== FIND STORES ====================== */}
      <section className="find-stores">
        <h2>FIND NEARBY STORES</h2>

        <div className="location-search-bar">
          <input
            type="text"
            placeholder="Search a location (e.g. Hyderabad, BITS Pilani)..."
            value={searchLocation}
            onChange={(e) => setSearchLocation(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && locatePlace()}
          />
          <button onClick={locatePlace}>Search</button>
        </div>

        <div className="distance-slider">
          <label>Search radius: {distanceKm} km</label>
          <input
            type="range"
            min="1"
            max="10"
            value={distanceKm}
            onChange={(e) => setDistanceKm(Number(e.target.value))}
          />
        </div>

        <div className="map-box">
          <MapContainer
            center={mapCenter}
            zoom={13}
            scrollWheelZoom={false}
            style={{
              height: "350px",
              width: "100%",
              borderRadius: "16px",
              overflow: "hidden",
            }}
          >
            <ChangeView center={mapCenter} zoom={13} />
            <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

            {stores.map((s) => (
              <Marker key={s.id} position={[s.lat, s.lon]} icon={storeIcon}>
                <Popup>
                  <strong>{s.name}</strong>
                  <br />
                  {s.address}
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        {stores.length === 0 && (
          <p className="no-stores-hint">
            Search a city or area to view grocery stores within {distanceKm} km.
          </p>
        )}
      </section>

      {/* FOOTER */}
      <footer>
        <div>
          <h3>MegaM</h3>
          <p>Fresh, quality groceries delivered to your door</p>
        </div>

        <div>
          <h3>Quick Links</h3>
          <a href="#">Home</a>
          <br />
          <a href="#">Shop</a>
          <br />
          <a href="#">Wholesale</a>
          <br />
          <a href="#">Contact</a>
        </div>

        <div>
          <h3>Customer Service</h3>

          {/* ✔ FIX: MAKE REVIEWS OPEN FEEDBACK PAGE */}
          <span
            style={{ cursor: "pointer", color: "#2f59ff" }}
            onClick={() => navigate("/feedback")}
          >
            Reviews
          </span>

          <br />
          <a href="#">FAQ</a>
          <br />
          <a href="#">Track your Order</a>
          <br />
          <a href="#">Return and Exchange</a>
        </div>
      </footer>
    </div>
  );
}

export default Home;