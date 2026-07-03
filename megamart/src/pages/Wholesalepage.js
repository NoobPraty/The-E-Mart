// src/pages/WholesalePage.jsx
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

const useQuery = () => new URLSearchParams(useLocation().search);

const WholesalePage = () => {
  const query = useQuery();
  const productId = Number(query.get("product_id"));
  const navigate = useNavigate();
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [wholesalers, setWholesalers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);

  const [selectedWholesaler, setSelectedWholesaler] = useState(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!productId) {
      alert("Invalid product");
      navigate("/");
      return;
    }
    loadData();
  }, [productId]);

  // -------------------------------
  // LOAD PRODUCT + WHOLESALERS
  // -------------------------------
  const loadData = async () => {
    setLoading(true);
    try {
      // Product
      const { data: prod } = await supabase
        .from("products")
        .select("*")
        .eq("id", productId)
        .single();

      setProduct(prod);

      // Wholesalers offering this product
      const { data: rows } = await supabase
        .from("wholesaler_products")
        .select(`
  id,
  wholesaler_id,
  product_id,
  stock,
  wholesale_price,
  min_order_qty,
  profile:profiles(name, phone),
  products(*)
`)

        .eq("product_id", productId)
        .order("wholesale_price", { ascending: true });

      const safeRows = rows || [];
      setWholesalers(safeRows);

      if (safeRows.length > 0) {
        setSelectedWholesaler(safeRows[0]);
        setQuantity(safeRows[0].min_order_qty || 1);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to load wholesale data");
    }
    setLoading(false);
  };

  // -------------------------------
  // PLACE ORDER
  // -------------------------------
  const placeWholesaleOrder = async () => {
  if (!user) return navigate("/login");
  if (!selectedWholesaler) return alert("Select a wholesaler");

  const role = user.user_metadata?.role;
  const minQty = selectedWholesaler.min_order_qty || 1;

  if (quantity < minQty)
    return alert(`Minimum order quantity is ${minQty}`);

  if (quantity > selectedWholesaler.stock)
    return alert("Wholesaler does not have enough stock");

  setPlacing(true);

  try {
    // -------------------------------------------------------
    // RETAILER → place wholesale order directly (unchanged)
    // -------------------------------------------------------
    if (role === "retailer") {
      const { data: order, error: orderErr } = await supabase
        .from("wholesaler_orders")
        .insert([
          {
            wholesaler_id: selectedWholesaler.wholesaler_id,
            retailer_id: user.id,
            total: selectedWholesaler.wholesale_price * quantity,
            status: "pending",
            shipping_address: "",
          },
        ])
        .select("id")
        .single();

      if (orderErr) throw orderErr;

      await supabase.from("wholesaler_order_items").insert([
        {
          wholesaler_order_id: order.id,
          product_id: productId,
          quantity,
          price: selectedWholesaler.wholesale_price,
        },
      ]);

      await supabase
        .from("wholesaler_products")
        .update({ stock: selectedWholesaler.stock - quantity })
        .eq("id", selectedWholesaler.id);

      alert("Wholesale order placed!");
      navigate("/retailer");
      return;
    }

    // -------------------------------------------------------
    // CUSTOMER → Add wholesale item to CART & go to CHECKOUT
    // -------------------------------------------------------
    await fetch("http://localhost:5000/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: user.id,
        product_id: productId,
        quantity,
        wholesale_price: selectedWholesaler.wholesale_price,
      }),
    });

    // Go to checkout.js with wholesale flag
    navigate(`/checkout?wholesale=1&product_id=${productId}`);

  } catch (err) {
    console.error(err);
    alert("Something went wrong");
  }

  setPlacing(false);
};


  // -------------------------------
  // UI
  // -------------------------------
  if (loading)
    return <p style={{ padding: 20 }}>Loading wholesale details...</p>;

  return (
    <div style={{ padding: "25px", maxWidth: 900, margin: "auto" }}>
      {/* PRODUCT HEADER */}
      {product && (
        <div
          style={{
            display: "flex",
            gap: 25,
            padding: 20,
            borderRadius: 12,
            background: "white",
            boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
            marginBottom: 30,
          }}
        >
          <img
            src={`${process.env.REACT_APP_SERVER_URL}/images/${product.image}`}
            alt={product.name}
            style={{
              width: 180,
              height: 180,
              borderRadius: 10,
              objectFit: "cover",
            }}
          />

          <div>
            <h2>{product.name}</h2>
            <p style={{ color: "#555" }}>
              Category: <b>{product.category}</b>
            </p>

            <p style={{ marginTop: 10, fontSize: "1.1rem" }}>
              Retail Price: <b>₹{product.price}</b>
            </p>
          </div>
        </div>
      )}

      <h2>Wholesalers Offering This Product</h2>

      {/* WHOLESALER LIST */}
      {wholesalers.length > 0 &&
        wholesalers.map((w) => (
          <div
            key={w.id}
            style={{
              padding: 18,
              marginTop: 15,
              borderRadius: 10,
              border:
                selectedWholesaler?.id === w.id
                  ? "2px solid #007bff"
                  : "1px solid #ddd",
              background: "white",
              boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
            }}
            onClick={() => {
              setSelectedWholesaler(w);
              setQuantity(w.min_order_qty);
            }}
          >
            <h3>{w.profile?.name || "Wholesaler"}</h3>

            <p>Wholesale Price: ₹{w.wholesale_price}</p>
            <p>Stock: {w.stock}</p>
            <p>Minimum Order: {w.min_order_qty}</p>

            {/* PRODUCT CARD LINK */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigate(
                  `/product/${productId}?wholesale=1&price=${w.wholesale_price}&min=${w.min_order_qty}&stock=${w.stock}`
                );
              }}
              style={{
                marginTop: 10,
                padding: "8px 12px",
                background: "#ff8800",
                color: "white",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              View Product (Wholesale Mode)
            </button>
          </div>
        ))}

      {/* ORDER BOX */}
      {selectedWholesaler && (
        <div
          style={{
            marginTop: 30,
            padding: 20,
            borderRadius: 12,
            background: "white",
            boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
          }}
        >
          <h3>Order Products</h3>

          <label>Quantity:</label>
          <input
            type="number"
            min={selectedWholesaler.min_order_qty}
            max={selectedWholesaler.stock}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            style={{ marginLeft: 10, padding: 6, width: 80 }}
          />

          <p style={{ marginTop: 15 }}>
            Total:{" "}
            <b>
              ₹{(selectedWholesaler.wholesale_price * quantity).toFixed(2)}
            </b>
          </p>

          <button
            onClick={placeWholesaleOrder}
            disabled={placing}
            style={{
              padding: "10px 20px",
              background: "#1976d2",
              color: "white",
              borderRadius: 6,
              border: "none",
              cursor: "pointer",
              marginTop: 10,
            }}
          >
            {placing ? "Placing..." : "Place Order"}
          </button>
        </div>
      )}
    </div>
  );
};

export default WholesalePage;
