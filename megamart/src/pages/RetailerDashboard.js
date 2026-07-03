// src/pages/RetailerDashboard.jsx
import React, { useEffect, useState, useRef } from "react";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

const RetailerDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [retailerProducts, setRetailerProducts] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [wholesaleOrders, setWholesaleOrders] = useState([]);

  const [loading, setLoading] = useState(true);

  // Add-product form
  const [newProductId, setNewProductId] = useState("");
  const [newStock, setNewStock] = useState("");
  const [newSellingPrice, setNewSellingPrice] = useState("");

  // Inline editing
  const [editingProductId, setEditingProductId] = useState(null);
  const [editStock, setEditStock] = useState("");
  const [editSellingPrice, setEditSellingPrice] = useState("");

  const [inventorySort, setInventorySort] = useState("name_asc");

  const pollingRef = useRef(null);
  const realtimeRef = useRef({ channels: [] });

  const [recentOrderIds, setRecentOrderIds] = useState(new Set());

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  // ----------------------------------------------------
  // LOAD DASHBOARD DATA
  // ----------------------------------------------------
  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    const retailerId = user.id;

    try {
      // 1) Retailer inventory + product details
      const { data: rps, error: rpsErr } = await supabase
        .from("retailer_products")
        .select("*, products(*)")
        .eq("retailer_id", retailerId);

      if (rpsErr) throw rpsErr;
      setRetailerProducts(rps || []);

      // 2) Full product catalog (for adding to inventory)
      const { data: catalog, error: catErr } = await supabase
        .from("products")
        .select("*");

      if (catErr) throw catErr;
      setAllProducts(catalog || []);

      // 3) Customer orders that include products this retailer sells
      const retailerProductIds = new Set((rps || []).map((rp) => rp.product_id));

      const { data: cust, error: custErr } = await supabase
        .from("order_items")
        .select(`
          id,
          product_id,
          quantity,
          price,
          products(*),
          orders(id, total, status, created_at)
        `);

      if (custErr) throw custErr;

      const relevantItems = (cust || []).filter((oi) =>
        retailerProductIds.has(oi.product_id)
      );

      const grouped = {};
      relevantItems.forEach((oi) => {
        const o = oi.orders;
        if (!o) return;
        if (!grouped[o.id]) {
          grouped[o.id] = {
            id: o.id,
            total: o.total,
            status: o.status,
            created_at: o.created_at,
            items: [],
          };
        }
        grouped[o.id].items.push(oi);
      });

      const customerOrdersArr = Object.values(grouped).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );

      setCustomerOrders(customerOrdersArr);

      // 4) Wholesale orders placed by this retailer
      const { data: wos, error: wosErr } = await supabase
        .from("wholesaler_orders")
        .select(`
          id,
          wholesaler_id,
          retailer_id,
          total,
          status,
          wholesalers:profiles(name),
          items:wholesaler_order_items(
            id,
            quantity,
            price,
            products(*)
          )
        `)
        .eq("retailer_id", retailerId)
        .order("id", { ascending: false });

      if (wosErr) throw wosErr;
      setWholesaleOrders(wos || []);
    } catch (err) {
      console.error("Dashboard load error:", err);
    }

    setLoading(false);
  };
  // ----------------------------------------------------
  // REALTIME / POLLING FOR ORDERS
  // ----------------------------------------------------
  useEffect(() => {
    if (!user) return;

    let subscribed = false;

    async function setupRealtime() {
      try {
        const orderChannel = supabase
          .channel("orders_changes")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders" },
            (payload) => {
              loadData();

              try {
                if (payload.eventType === "INSERT" || payload.type === "INSERT") {
                  const newId = payload.new?.id ?? payload.record?.id;
                  if (newId) {
                    setRecentOrderIds((prev) => new Set(prev).add(newId));
                    setTimeout(() => {
                      setRecentOrderIds((prev) => {
                        const copy = new Set(prev);
                        copy.delete(newId);
                        return copy;
                      });
                    }, 10000);
                  }
                }
              } catch {}
            }
          )
          .subscribe();

        const itemChannel = supabase
          .channel("order_items_changes")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "order_items" },
            () => loadData()
          )
          .subscribe();

        realtimeRef.current.channels = [orderChannel, itemChannel];
        subscribed = true;

        if (pollingRef.current) {
          clearInterval(pollingRef.current);
          pollingRef.current = null;
        }
      } catch (err) {
        console.warn(
          "Realtime subscription failed, falling back to polling",
          err
        );
      }

      setTimeout(() => {
        if (!subscribed && !pollingRef.current) {
          pollingRef.current = setInterval(loadData, 10000);
        }
      }, 800);
    }

    setupRealtime();

    return () => {
      try {
        realtimeRef.current.channels.forEach((ch) => {
          try {
            if (supabase.removeSubscription) supabase.removeSubscription(ch);
            if (ch.unsubscribe) ch.unsubscribe();
          } catch {}
        });
        realtimeRef.current.channels = [];
      } catch {}

      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [user]);

  // ----------------------------------------------------
  // ADD PRODUCT TO RETAILER INVENTORY
  // ----------------------------------------------------
  const addProduct = async () => {
    if (!newProductId || !newStock) {
      alert("Please choose product and stock");
      return;
    }

    const retailerId = user.id;
    const product = allProducts.find((p) => p.id === Number(newProductId));
    const selling = newSellingPrice
      ? Number(newSellingPrice)
      : product
      ? Number(product.price || 0)
      : 0;

    try {
      const { error } = await supabase.from("retailer_products").insert([
        {
          retailer_id: retailerId,
          product_id: Number(newProductId),
          stock: Number(newStock),
          selling_price: selling,
        },
      ]);

      if (error) {
        alert(error.message);
        return;
      }

      if (selling > 0) {
        await supabase
          .from("products")
          .update({ price: selling })
          .eq("id", Number(newProductId));
      }

      alert("Product added to your store!");
      setNewProductId("");
      setNewStock("");
      setNewSellingPrice("");
      loadData();
    } catch (err) {
      console.error("Add product error:", err);
      alert("Failed to add product");
    }
  };

  const handleNewProductChange = (value) => {
    setNewProductId(value);
    const product = allProducts.find((p) => p.id === Number(value));
    if (product) {
      setNewSellingPrice(String(product.price || 0));
    } else {
      setNewSellingPrice("");
    }
  };

  // ----------------------------------------------------
  // UPDATE CUSTOMER ORDER STATUS
  // ----------------------------------------------------
  const updateOrderStatus = async (orderId, status) => {
    const { error } = await supabase
      .from("orders")
      .update({ status })
      .eq("id", orderId);

    if (error) alert(error.message);
    else loadData();
  };

  // ----------------------------------------------------
  // INLINE EDITING OF INVENTORY
  // ----------------------------------------------------
  const startEditingStock = (rp) => {
    setEditingProductId(rp.id);
    setEditStock(String(rp.stock ?? ""));
    const initialPrice =
      rp.selling_price ??
      (rp.products ? Number(rp.products.price || 0) : 0);

    setEditSellingPrice(
      initialPrice !== null && initialPrice !== undefined
        ? String(initialPrice)
        : ""
    );
  };

  const cancelEditingStock = () => {
    setEditingProductId(null);
    setEditStock("");
    setEditSellingPrice("");
  };

  const saveEditingStock = async (rp) => {
    if (!editStock) {
      alert("Stock cannot be empty");
      return;
    }
    if (!editSellingPrice) {
      alert("Selling price cannot be empty");
      return;
    }

    const stockNum = Number(editStock);
    const priceNum = Number(editSellingPrice);

    if (isNaN(stockNum) || isNaN(priceNum)) {
      alert("Invalid stock or price");
      return;
    }

    try {
      const { error } = await supabase
        .from("retailer_products")
        .update({
          stock: stockNum,
          selling_price: priceNum,
        })
        .eq("id", rp.id);

      if (error) {
        alert(error.message);
        return;
      }

      await supabase
        .from("products")
        .update({ price: priceNum })
        .eq("id", rp.product_id);

      alert("Inventory updated");
      cancelEditingStock();
      loadData();
    } catch (err) {
      console.error("Update inventory error:", err);
      alert("Failed to update inventory");
    }
  };
  // ----------------------------------------------------
  // METRICS & SORTING
  // ----------------------------------------------------
  const totalInventoryItems = retailerProducts.length;
  const totalInventoryUnits = retailerProducts.reduce(
    (sum, rp) => sum + (rp.stock || 0),
    0
  );
  const customerPending = customerOrders.filter(
    (o) => o.status !== "delivered"
  ).length;
  const wholesalePending = wholesaleOrders.filter(
    (o) => o.status !== "delivered"
  ).length;

  const sortedInventory = [...retailerProducts].sort((a, b) => {
    const nameA = a.products?.name?.toLowerCase() || "";
    const nameB = b.products?.name?.toLowerCase() || "";
    const stockA = a.stock ?? 0;
    const stockB = b.stock ?? 0;

    switch (inventorySort) {
      case "name_asc":
        return nameA.localeCompare(nameB);
      case "name_desc":
        return nameB.localeCompare(nameA);
      case "stock_asc":
        return stockA - stockB;
      case "stock_desc":
        return stockB - stockA;
      default:
        return 0;
    }
  });

  if (loading)
    return <div style={{ padding: 25 }}>Loading dashboard...</div>;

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
          <h1 style={{ margin: 0 }}>Retailer Dashboard</h1>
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
            borderRadius: 6,
            border: "none",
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
        <MetricCard label="Inventory Products" value={totalInventoryItems} />
        <MetricCard label="Total Units in Stock" value={totalInventoryUnits} />
        <MetricCard
          label="Customer Orders (Active)"
          value={customerPending}
        />
        <MetricCard
          label="Wholesale Orders (Active)"
          value={wholesalePending}
        />
      </div>

      {/* MAIN CONTENT */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: 24,
          alignItems: "flex-start",
        }}
      >
        {/* INVENTORY */}
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
            }}
          >
            <h2 style={{ margin: 0 }}>Your Inventory</h2>

            <select
              value={inventorySort}
              onChange={(e) => setInventorySort(e.target.value)}
              style={{
                padding: 6,
                borderRadius: 6,
                border: "1px solid #ccc",
                fontSize: "0.9rem",
              }}
            >
              <option value="name_asc">Name (A → Z)</option>
              <option value="name_desc">Name (Z → A)</option>
              <option value="stock_asc">Stock (Low → High)</option>
              <option value="stock_desc">Stock (High → Low)</option>
            </select>
          </div>

          {sortedInventory.length === 0 ? (
            <p>No inventory yet.</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: 16,
              }}
            >
              {sortedInventory.map((rp) => {
                const lowStock = (rp.stock ?? 0) <= 10 && (rp.stock ?? 0) > 0;
                const outOfStock = (rp.stock ?? 0) === 0;
                const isEditing = editingProductId === rp.id;

                const basePrice = rp.products
                  ? Number(rp.products.price || 0)
                  : 0;
                const effectiveSelling =
                  rp.selling_price != null ? rp.selling_price : basePrice;

                return (
                  <div
                    key={rp.id}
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

                    {rp.products?.image && (
                      <img
                        src={`${process.env.REACT_APP_SERVER_URL}/images/${rp.products.image}`}
                        alt={rp.products?.name}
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
                        {rp.products?.name}
                      </h3>

                      {rp.products?.category && (
                        <p
                          style={{
                            margin: "4px 0",
                            color: "#777",
                            fontSize: "0.85rem",
                          }}
                        >
                          Category: {rp.products.category}
                        </p>
                      )}
                    </div>

                    {/* Selling Price */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontSize: "0.9rem",
                      }}
                    >
                      <span>Selling Price:</span>

                      {isEditing ? (
                        <input
                          type="number"
                          value={editSellingPrice}
                          onChange={(e) => setEditSellingPrice(e.target.value)}
                          style={{
                            width: 90,
                            textAlign: "right",
                            padding: 2,
                          }}
                        />
                      ) : (
                        <strong>₹{effectiveSelling.toFixed(2)}</strong>
                      )}
                    </div>

                    {/* Stock */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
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
                        <strong>{rp.stock}</strong>
                      )}
                    </div>

                    {/* Actions */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        marginTop: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <button
                        onClick={() =>
                          navigate(`/wholesale?product_id=${rp.product_id}`)
                        }
                        style={{
                          flex: 1,
                          padding: "6px 8px",
                          borderRadius: 6,
                          border: "none",
                          background: "#1976d2",
                          color: "white",
                          cursor: "pointer",
                          fontSize: "0.8rem",
                        }}
                      >
                        Buy from Wholesaler
                      </button>

                      {isEditing ? (
                        <>
                          <button
                            onClick={() => saveEditingStock(rp)}
                            style={{
                              padding: "6px 8px",
                              borderRadius: 6,
                              border: "none",
                              background: "green",
                              color: "white",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelEditingStock}
                            style={{
                              padding: "6px 8px",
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
                          onClick={() => startEditingStock(rp)}
                          style={{
                            padding: "6px 8px",
                            borderRadius: 6,
                            border: "1px solid #1976d2",
                            background: "white",
                            color: "#1976d2",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          Edit Stock / Price
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {/* ADD PRODUCT TO INVENTORY */}
        <div>
          <div
            style={{
              borderRadius: 12,
              padding: 16,
              background: "white",
              boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            }}
          >
            <h2 style={{ marginTop: 0 }}>Add Product to Your Store</h2>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <select
                value={newProductId}
                onChange={(e) => handleNewProductChange(e.target.value)}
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
                placeholder="Initial Stock"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              />

              <input
                type="number"
                placeholder="Selling Price (₹)"
                value={newSellingPrice}
                onChange={(e) => setNewSellingPrice(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 6,
                  border: "1px solid #ccc",
                }}
              />

              <button
                onClick={addProduct}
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
                Add to Inventory
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* CUSTOMER ORDERS */}
      <div style={{ marginTop: 40 }}>
        <h2>Customer Orders</h2>

        {customerOrders.length === 0 ? (
          <p>No customer orders yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {customerOrders.map((o) => {
              const isRecent = recentOrderIds.has(o.id);
              return (
                <div
                  key={o.id}
                  style={{
                    borderRadius: 12,
                    padding: 16,
                    background: isRecent
                      ? "linear-gradient(90deg, rgba(255,244,224,1) 0%, rgba(255,250,240,1) 100%)"
                      : "white",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                    transition: "background 0.4s ease",
                  }}
                >
                  <div style={{ marginTop: 8 }}>
                    <button
                      onClick={() => navigate(`/retailer/order/${o.id}`)}
                      style={{
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: "none",
                        background: "#1976d2",
                        color: "white",
                        cursor: "pointer",
                        marginTop: 6,
                      }}
                    >
                      View Details
                    </button>
                  </div>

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
                        Status:{" "}
                        <strong style={{ textTransform: "capitalize" }}>
                          {o.status}
                        </strong>
                      </p>
                      <p
                        style={{
                          margin: "4px 0",
                          color: "#666",
                          fontSize: 13,
                        }}
                      >
                        Placed:{" "}
                        {o.created_at
                          ? new Date(o.created_at).toLocaleString()
                          : "—"}
                      </p>
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontWeight: 600 }}>
                        Total: ₹{Number(o.total || 0).toFixed(2)}
                      </div>

                      <div style={{ marginTop: 4 }}>
                        <span style={{ marginRight: 6 }}>Update Status:</span>
                        <select
                          value={o.status}
                          onChange={(e) =>
                            updateOrderStatus(o.id, e.target.value)
                          }
                          style={{
                            padding: 4,
                            borderRadius: 4,
                            border: "1px solid #ccc",
                          }}
                        >
                          <option value="pending">Pending</option>
                          <option value="packed">Packed</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                        </select>
                      </div>
                    </div>
                  </div>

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
              );
            })}
          </div>
        )}
      </div>

      {/* WHOLESALE ORDERS */}
      <div style={{ marginTop: 40 }}>
        <h2>Your Wholesale Purchases</h2>

        {wholesaleOrders.length === 0 ? (
          <p>No wholesale orders placed.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {wholesaleOrders.map((wo) => (
              <div
                key={wo.id}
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
                  <div style={{ marginTop: 8 }}>
                    <button
                      onClick={() =>
                        navigate(`/retailer/wholesale/${wo.id}`)
                      }
                      style={{
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: "none",
                        background: "#1976d2",
                        color: "white",
                        cursor: "pointer",
                      }}
                    >
                      View Wholesale
                    </button>
                  </div>

                  <div>
                    <h3 style={{ margin: 0 }}>Wholesale Order #{wo.id}</h3>
                    <p style={{ margin: "4px 0", color: "#666" }}>
                      Wholesaler: {wo.wholesalers?.name || wo.wholesaler_id}
                    </p>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 600 }}>
                      Total: ₹{Number(wo.total || 0).toFixed(2)}
                    </div>
                    <p style={{ margin: "4px 0", color: "#666" }}>
                      Status: {wo.status}
                    </p>
                  </div>
                </div>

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

                  {(wo.items || []).map((i) => (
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
                        <span>{i.products?.name}</span>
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

export default RetailerDashboard;
