import { BrowserRouter as Router, Routes, Route } from "react-router-dom";

import Home from "./pages/Home";
import Dairy from "./pages/dairy";
import Fresh from "./pages/fresh";
import Cleaning from "./pages/cleaning";
import Snacks from "./pages/snacks";
import HealthBeauty from "./pages/Hb";
import Essentials from "./pages/ess";

import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Cart from "./pages/cart";
import Checkout from "./pages/checkout";
import OtpLogin from "./pages/OtpLogin";

import { CartProvider } from "./context/addtocar";
import { AuthProvider } from "./context/AuthContext";
import PrivateRoute from "./components/PrivateRoute";
import RoleRoute from "./components/RoleRoute";

import RetailerDashboard from "./pages/RetailerDashboard";
import WholesalerDashboard from "./pages/WholesalerDashboard";
import WholesalePage from "./pages/Wholesalepage";
import Wishlist from "./pages/Wishlist";
import LoginRetailer from "./pages/LoginRetailer";
import LoginWholesaler from "./pages/LoginWholesaler";
import Profile from "./pages/Profile";
import Orders from "./pages/Orders";
import FindStores from "./pages/FindStores";
import ProductPage from "./pages/ProductPage";

// ⭐ Newly added imports from second file
import AdminOfflineOrders from "./pages/AdminOfflineOrder";
import CreateOfflineOrder from "./pages/CreateOfflineOrder";
import OfflineOrderDetails from "./pages/OfflineOrderDetails";
import RetailerOrderDetails from "./pages/RetailerOrderDetails";
import PaymentPage from "./pages/payment";
import FeedbackPage from "./pages/feedback";
import OrderTracking from "./pages/OrderTracking";
import OrderSuccess from "./pages/OrderSuccess";

function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Router>
          <Routes>

            {/* ----------------------- */}
            {/* PUBLIC ROUTES          */}
            {/* ----------------------- */}
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/otp-login" element={<OtpLogin />} />
            <Route path="/login-retailer" element={<LoginRetailer />} />
            <Route path="/login-wholesaler" element={<LoginWholesaler />} />

            {/* Wholesale browsing (public) */}
            <Route path="/wholesale" element={<WholesalePage />} />

            {/* CATEGORY ROUTES */}
            <Route path="/dairy" element={<Dairy />} />
            <Route path="/fresh" element={<Fresh />} />
            <Route path="/cleaning" element={<Cleaning />} />
            <Route path="/snacks" element={<Snacks />} />
            <Route path="/ess" element={<Essentials />} />
            <Route path="/hb" element={<HealthBeauty />} />
            <Route path="/find-stores" element={<FindStores />} />
            <Route path="/product/:id" element={<ProductPage />} />

            {/* ----------------------- */}
            {/* CUSTOMER PROTECTED     */}
            {/* ----------------------- */}
            <Route
              path="/cart"
              element={
                <PrivateRoute>
                  <Cart />
                </PrivateRoute>
              }
            />

            <Route
              path="/wishlist"
              element={
                <PrivateRoute>
                  <Wishlist />
                </PrivateRoute>
              }
            />

            <Route
              path="/checkout"
              element={
                <PrivateRoute>
                  <Checkout />
                </PrivateRoute>
              }
            />

            {/* Profile + Orders */}
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <Profile />
                </PrivateRoute>
              }
            />

            <Route
              path="/orders"
              element={
                <PrivateRoute>
                  <Orders />
                </PrivateRoute>
              }
            />

            {/* ----------------------- */}
            {/* RETAILER / WHOLESALER ROUTES  */}
            {/* ----------------------- */}

            <Route
              path="/retailer"
              element={
                <PrivateRoute>
                  <RetailerDashboard />
                </PrivateRoute>
              }
            />

            <Route
              path="/wholesaler"
              element={
                <PrivateRoute>
                  <WholesalerDashboard />
                </PrivateRoute>
              }
            />

            {/* ----------------------- */}
            {/* NEW ROUTES FROM FILE 2 */}
            {/* ----------------------- */}

            {/* CREATE OFFLINE ORDER */}
            <Route
              path="/offline-order/create"
              element={
                <PrivateRoute>
                  <CreateOfflineOrder />
                </PrivateRoute>
              }
            />

            {/* ADMIN OFFLINE ORDERS */}
            <Route
              path="/admin/offline-orders"
              element={
                <PrivateRoute>
                  <AdminOfflineOrders />
                </PrivateRoute>
              }
            />

            {/* ADMIN OFFLINE ORDER DETAILS */}
            <Route
              path="/admin/offline-order/:id"
              element={
                <PrivateRoute>
                  <OfflineOrderDetails />
                </PrivateRoute>
              }
            />

            {/* RETAILER ORDER DETAILS */}
            <Route
              path="/retailer/order/:id"
              element={
                <PrivateRoute>
                  <RetailerOrderDetails />
                </PrivateRoute>
              }
            />

            {/* PAYMENT */}
            <Route
              path="/payment/:orderId"
              element={
                <PrivateRoute>
                  <PaymentPage />
                </PrivateRoute>
              }
            />

            {/* FEEDBACK */}
            <Route
              path="/feedback"
              element={
                <PrivateRoute>
                  <FeedbackPage />
                </PrivateRoute>
              }
            />

            {/* ORDER TRACKING */}
            <Route
              path="/order/:orderId"
              element={
                <PrivateRoute>
                  <OrderTracking />
                </PrivateRoute>
              }
            />

            {/* ORDER SUCCESS */}
            <Route
              path="/ordersuccess"
              element={
                <PrivateRoute>
                  <OrderSuccess />
                </PrivateRoute>
              }
            />

            {/* ----------------------- */}
            {/* 404 PAGE               */}
            {/* ----------------------- */}
            <Route
              path="*"
              element={
                <div style={{ padding: 40 }}>
                  <h2>404 — Page Not Found</h2>
                  <a href="/">Go Home</a>
                </div>
              }
            />
          </Routes>
        </Router>
      </CartProvider>
    </AuthProvider>
  );
}

export default App;