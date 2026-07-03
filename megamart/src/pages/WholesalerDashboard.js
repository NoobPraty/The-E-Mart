import React, { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

const WholesalerDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [myProducts, setMyProducts] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const [productId, setProductId] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [minQty, setMinQty] = useState("");

  // inline editing state
  const [editingProductId, setEditingProductId] = useState(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editMinQty, setEditMinQty] = useState("");

  // sorting + order filters/search
  const [productSort, setProductSort] = useState("name_asc");
  const [orderFilter, setOrderFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");

  useEffect(() => {
    loadData();
  }, [user]);

  // ----------------------------------------------
  // LOAD WHOLESALER PRODUCTS + ORDERS + CATALOG
  // ----------------------------------------------
  const loadData = async () => {
    if (!user) return;

    setLoading(true);

    try {
      const wholesalerId = user.id;

      // 1️⃣ Load products this wholesaler sells
      const { data: wp } = await supabase
        .from("wholesaler_products")
        .select("*, products(*)")
        .eq("wholesaler_id", wholesalerId);

      setMyProducts(wp || []);

      // 2️⃣ Load product catalog (for adding new listing)
      const { data: allP } = await supabase.from("products").select("*");
      setAllProducts(allP || []);

      // 3️⃣ Load wholesale orders
      const { data: wOrders } = await supabase
        .from("wholesaler_orders")
        .select(`
          id,
          wholesaler_id,
          retailer_id,
          total,
          status,
          shipping_address,
          retailer:profiles(name),
          items:wholesaler_order_items(
            id,
            quantity,
            price,
            product_id,
            products(*)
          )
        `)
        .eq("wholesaler_id", wholesalerId)
        .order("id", { ascending: false });

      setOrders(wOrders || []);
    } catch (err) {
      console.error(err);
    }

    setLoading(false);
  };

  // ----------------------------------------------
  // ADD PRODUCT LISTING
  // ----------------------------------------------
  const addListing = async () => {
    if (!productId || !price || !stock || !minQty) {
      alert("Fill all fields");
      return;
    }

    const { error } = await supabase.from("wholesaler_products").insert([
      {
        wholesaler_id: user.id,
        product_id: Number(productId),
        wholesale_price: Number(price),
        stock: Number(stock),
        min_order_qty: Number(minQty),
      },
    ]);

    if (error) {
      alert(error.message);
    } else {
      alert("Product added to wholesaler listing!");
      setProductId("");
      setPrice("");
      setStock("");
      setMinQty("");
      loadData();
    }
  };

  // ----------------------------------------------
  // INLINE EDITING HANDLERS
  // ----------------------------------------------
  const startEditing = (p) => {
    setEditingProductId(p.id);
    setEditPrice(String(p.wholesale_price ?? ""));
    setEditStock(String(p.stock ?? ""));
    setEditMinQty(String(p.min_order_qty ?? ""));
  };

  const cancelEditing = () => {
    setEditingProductId(null);
    setEditPrice("");
    setEditStock("");
    setEditMinQty("");
  };

  const saveEditing = async (p) => {
    if (!editPrice || !editStock || !editMinQty) {
      alert("Please fill all fields");
      return;
    }

    const { error } = await supabase
      .from("wholesaler_products")
      .update({
        wholesale_price: Number(editPrice),
        stock: Number(editStock),
        min_order_qty: Number(editMinQty),
      })
      .eq("id", p.id);

    if (error) {
      alert(error.message);
      return;
    }

    alert("Listing updated");
    cancelEditing();
    loadData();
  };

  // ----------------------------------------------
  // UPDATE ORDER STATUS
  // ----------------------------------------------
  const updateOrderStatus = async (order, newStatus) => {
    const orderId = order.id;

    // When delivered → Add to retailer stock
    if (newStatus === "delivered") {
      for (const item of order.items || []) {
        const retailerId = order.retailer_id;

        // Check if retailer already has this product
        const { data: rCheck } = await supabase
          .from("retailer_products")
          .select("*")
          .eq("retailer_id", retailerId)
          .eq("product_id", item.product_id)
          .maybeSingle();

        if (rCheck) {
          // update stock
          await supabase
            .from("retailer_products")
            .update({ stock: rCheck.stock + item.quantity })
            .eq("id", rCheck.id);
        } else {
          // create retailer inventory entry
          await supabase.from("retailer_products").insert([
            {
              retailer_id: retailerId,
              product_id: item.product_id,
              stock: item.quantity,
            },
          ]);
        }
      }
    }

    const { error } = await supabase
      .from("wholesaler_orders")
      .update({ status: newStatus })
      .eq("id", orderId);

    if (error) alert(error.message);
    else loadData();
  };

  // ----------------------------------------------
  // METRICS
  // ----------------------------------------------
  const totalListings = myProducts.length;
  const totalStock = myProducts.reduce((sum, p) => sum + (p.stock || 0), 0);
  const pendingOrders = orders.filter((o) => o.status !== "delivered").length;
  const totalRevenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);

  // ----------------------------------------------
  // SORT PRODUCTS
  // ----------------------------------------------
  const sortedProducts = [...myProducts].sort((a, b) => {
    const nameA = a.products?.name?.toLowerCase() || "";
    const nameB = b.products?.name?.toLowerCase() || "";
    const priceA = a.wholesale_price ?? 0;
    const priceB = b.wholesale_price ?? 0;
    const stockA = a.stock ?? 0;
    const stockB = b.stock ?? 0;

    switch (productSort) {
      case "name_asc":
        return nameA.localeCompare(nameB);
      case "name_desc":
        return nameB.localeCompare(nameA);
      case "price_asc":
        return priceA - priceB;
      case "price_desc":
        return priceB - priceA;
      case "stock_asc":
        return stockA - stockB;
      case "stock_desc":
        return stockB - stockA;
      default:
        return 0;
    }
  });

  // ----------------------------------------------
  // FILTER + SEARCH ORDERS
  // ----------------------------------------------
  const normalizedSearch = orderSearch.trim().toLowerCase();

  const filteredOrders = orders
    .filter((o) => {
      if (orderFilter === "all") return true;
      return o.status === orderFilter;
    })
    .filter((o) => {
      if (!normalizedSearch) return true;
      const idMatch = String(o.id).includes(normalizedSearch);
      const retailerName = o.retailer?.name?.toLowerCase() || "";
      const retailerMatch = retailerName.includes(normalizedSearch);
      const productMatch = (o.items || []).some((i) =>
        (i.products?.name || "").toLowerCase().includes(normalizedSearch)
      );
      return idMatch || retailerMatch || productMatch;
    });

  if (loading)
    return <div style={{ padding: 30 }}>Loading dashboard...</div>;

  return (
    <div
      style={{
        padding: "30px",
        maxWidth: 1100,
        margin: "0 auto",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* HEADER */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>Wholesaler Dashboard</h1>
          <p style={{ marginTop: 4, color: "#555" }}>
            Welcome, {user?.user_metadata?.name || user?.email}
          </p>
        </div>

        <button
          onClick={() => {
            logout();
            navigate("/login");
          }}
          style={{
            padding: "8px 16px",
            background: "red",
            color: "white",
            border: "none",
            borderRadius: 6,
            cursor: "pointer",
          }}
        >
          Logout
        </button>
      </div>

      {/* TOP METRICS */}
      <div
        style={{
          display: "flex",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 30,
        }}
      >
        <MetricCard label="Active Listings" value={totalListings} />
        <MetricCard label="Total Stock Units" value={totalStock} />
        <MetricCard label="Pending Orders" value={pendingOrders} />
        <MetricCard
          label="Total Revenue (₹)"
          value={totalRevenue.toFixed(2)}
        />
      </div>

      {/* MAIN CONTENT: LEFT = PRODUCTS, RIGHT = ADD LISTING */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: 24,
          alignItems: "flex-start",
        }}
      >
        {/* LEFT: YOUR WHOLESALE PRODUCTS */}
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <h2>Your Wholesale Products</h2>

            <select
              value={productSort}
              onChange={(e) => setProductSort(e.target.value)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: "1px solid #ccc",
                fontSize: "0.9rem",
              }}
            >
              <option value="name_asc">Name (A → Z)</option>
              <option value="name_desc">Name (Z → A)</option>
              <option value="price_asc">Price (Low → High)</option>
              <option value="price_desc">Price (High → Low)</option>
              <option value="stock_asc">Stock (Low → High)</option>
              <option value="stock_desc">Stock (High → Low)</option>
            </select>
          </div>

          {sortedProducts.length === 0 ? (
            <p>You haven't listed any products yet.</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: 16,
              }}
            >
              {sortedProducts.map((p) => {
                const lowStock = (p.stock ?? 0) <= 10 && (p.stock ?? 0) > 0;
                const outOfStock = (p.stock ?? 0) === 0;
                const isEditing = editingProductId === p.id;

                return (
                  <div
                    key={p.id}
                    style={{
                      borderRadius: 12,
                      padding: 14,
                      background: "white",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      position: "relative",
                    }}
                  >
                    {/* BADGE */}
                    {(lowStock || outOfStock) && (
                      <div
                        style={{
                          position: "absolute",
                          top: 10,
                          right: 10,
                          padding: "2px 8px",
                          borderRadius: 999,
                          fontSize: "0.7rem",
                          color: "white",
                          background: outOfStock ? "#d32f2f" : "#f9a825",
                        }}
                      >
                        {outOfStock ? "Out of Stock" : "Low Stock"}
                      </div>
                    )}

                    {/* IMAGE */}
                    {p.products?.image && (
                      <img
                        src={`${process.env.REACT_APP_SERVER_URL}/images/${p.products.image}`}
                        alt={p.products?.name}
                        style={{
                          width: "100%",
                          height: 140,
                          objectFit: "cover",
                          borderRadius: 8,
                          marginBottom: 6,
                        }}
                      />
                    )}

                    <div>
                      <h3
                        style={{
                          margin: 0,
                          fontSize: "1rem",
                          fontWeight: 600,
                        }}
                      >
                        {p.products?.name}
                      </h3>
                      {p.products?.category && (
                        <p
                          style={{
                            margin: "4px 0",
                            color: "#777",
                            fontSize: "0.85rem",
                          }}
                        >
                          Category: {p.products.category}
                        </p>
                      )}
                    </div>

                    {/* FIELDS: VIEW OR EDIT MODE */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.9rem",
                        marginTop: 4,
                      }}
                    >
                      <span>Wholesale:</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          style={{
                            width: 80,
                            textAlign: "right",
                            padding: 2,
                          }}
                        />
                      ) : (
                        <strong>₹{p.wholesale_price}</strong>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.9rem",
                      }}
                    >
                      <span>Stock:</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editStock}
                          onChange={(e) => setEditStock(e.target.value)}
                          style={{
                            width: 80,
                            textAlign: "right",
                            padding: 2,
                          }}
                        />
                      ) : (
                        <strong>{p.stock}</strong>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "0.9rem",
                      }}
                    >
                      <span>Min Order:</span>
                      {isEditing ? (
                        <input
                          type="number"
                          value={editMinQty}
                          onChange={(e) => setEditMinQty(e.target.value)}
                          style={{
                            width: 80,
                            textAlign: "right",
                            padding: 2,
                          }}
                        />
                      ) : (
                        <strong>{p.min_order_qty}</strong>
                      )}
                    </div>

                    {/* EDIT / SAVE BUTTONS */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "flex-end",
                        gap: 8,
                        marginTop: 8,
                      }}
                    >
                      {isEditing ? (
                        <>
                          <button
                            onClick={() => saveEditing(p)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 6,
                              border: "none",
                              background: "#1976d2",
                              color: "white",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelEditing}
                            style={{
                              padding: "4px 8px",
                              borderRadius: 6,
                              border: "1px solid #ccc",
                              background: "white",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => startEditing(p)}
                          style={{
                            padding: "4px 8px",
                            borderRadius: 6,
                            border: "1px solid #1976d2",
                            background: "white",
                            color: "#1976d2",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: ADD NEW LISTING */}
        <div>
          <div
            style={{
              borderRadius: 12,
              padding: 16,
              background: "white",
              boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            }}
          >
            <h2 style={{ marginTop: 0 }}>Add New Listing</h2>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              >
                <option value="">Select product</option>
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                placeholder="Wholesale Price"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              />

              <input
                type="number"
                placeholder="Stock"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              />

              <input
                type="number"
                placeholder="Min. Order Qty"
                value={minQty}
                onChange={(e) => setMinQty(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              />

              <button
                onClick={addListing}
                style={{
                  padding: "8px 12px",
                  marginTop: 4,
                  background: "green",
                  color: "white",
                  borderRadius: 6,
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Add Listing
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================= */}
      {/* SECTION 2 — WHOLESALE ORDERS                            */}
      {/* ======================================================= */}
      <div style={{ marginTop: 40 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 10,
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <h2 style={{ margin: 0 }}>Wholesale Orders</h2>

          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            {/* Filter Tabs */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                ["all", "All"],
                ["pending", "Pending"],
                ["accepted", "Accepted"],
                ["packed", "Packed"],
                ["shipped", "Shipped"],
                ["delivered", "Delivered"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setOrderFilter(value)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    border:
                      orderFilter === value
                        ? "1px solid #1976d2"
                        : "1px solid #ccc",
                    background:
                      orderFilter === value ? "#e3f2fd" : "white",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Search */}
            <input
              type="text"
              placeholder="Search by order, retailer, product..."
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: "1px solid #ccc",
                minWidth: 220,
                fontSize: "0.85rem",
              }}
            />
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <p>No orders found.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {filteredOrders.map((o) => (
              <div
                key={o.id}
                style={{
                  borderRadius: 12,
                  padding: 16,
                  background: "white",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                    gap: 8,
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0 }}>Order #{o.id}</h3>
                    <p style={{ margin: "4px 0", color: "#666" }}>
                      Retailer: {o.retailer?.name || o.retailer_id}
                    </p>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 600 }}>
                      Total: ₹{Number(o.total || 0).toFixed(2)}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <span style={{ marginRight: 6 }}>Status:</span>
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o, e.target.value)}
                        style={{
                          padding: 4,
                          borderRadius: 4,
                          border: "1px solid #ccc",
                        }}
                      >
                        <option value="pending">Pending</option>
                        <option value="accepted">Accepted</option>
                        <option value="packed">Packed</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* ORDER ITEMS WITH IMAGES */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "3fr 1fr 1fr 1fr",
                    gap: 6,
                    fontSize: "0.9rem",
                    marginTop: 10,
                    borderTop: "1px solid #eee",
                    paddingTop: 8,
                  }}
                >
                  <strong>Product</strong>
                  <strong>Qty</strong>
                  <strong>Price</strong>
                  <strong>Subtotal</strong>

                  {(o.items || []).map((i) => (
                    <React.Fragment key={i.id}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        {i.products?.image && (
                          <img
                            src={`${process.env.REACT_APP_SERVER_URL}/images/${i.products.image}`}
                            alt={i.products?.name}
                            style={{
                              width: 32,
                              height: 32,
                              objectFit: "cover",
                              borderRadius: 4,
                            }}
                          />
                        )}
                        <span>{i.products?.name || i.product_id}</span>
                      </div>
                      <span>{i.quantity}</span>
                      <span>₹{i.price}</span>
                      <span>₹{(i.price * i.quantity).toFixed(2)}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Small metric card component
const MetricCard = ({ label, value }) => (
  <div
    style={{
      flex: "1 1 200px",
      borderRadius: 12,
      padding: 14,
      background: "white",
      boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
      minWidth: 200,
    }}
  >
    <div style={{ fontSize: "0.85rem", color: "#777" }}>{label}</div>
    <div style={{ fontSize: "1.4rem", fontWeight: 600, marginTop: 4 }}>
      {value}
    </div>
  </div>
);

export default WholesalerDashboard;


