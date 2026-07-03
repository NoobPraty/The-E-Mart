// src/pages/Login.js
import React, { useState } from "react";
import "../styles/login.css";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../supabaseClient";

const Login = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  // Role just for redirect (customer / retailer / wholesaler)
  const [loginRole, setLoginRole] = useState("customer");

  const redirectByRole = (role) => {
    if (role === "retailer") navigate("/retailer");
    else if (role === "wholesaler") navigate("/wholesaler");
    else navigate("/");
  };

  // EMAIL + PASSWORD LOGIN
  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;

      const { data: sessionData } = await supabase.auth.getSession();
      const loggedUser = sessionData?.session?.user || data?.user;
      if (loggedUser) setUser(loggedUser);

      // use dropdown choice for destination
      redirectByRole(loginRole);
    } catch (err) {
      console.error("Email login error:", err);
      alert(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  // GOOGLE LOGIN – we only use it for redirect, not role security
  const handleGoogleLogin = async () => {
    // remember chosen role just for after redirect
    sessionStorage.setItem("login-role", loginRole);

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) alert(error.message);
  };

  // After Google returns, we can redirect once
  if (typeof window !== "undefined") {
    const storedRole = sessionStorage.getItem("login-role");
    if (storedRole) {
      sessionStorage.removeItem("login-role");
      // tiny delay so AuthContext can pick up the session
      setTimeout(() => redirectByRole(storedRole), 300);
    }
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <h1>Login</h1>

        {/* Role selector just for navigation */}
        <select
          value={loginRole}
          onChange={(e) => setLoginRole(e.target.value)}
          style={{ marginBottom: 15 }}
        >
          <option value="customer">Customer</option>
          <option value="retailer">Retailer</option>
          <option value="wholesaler">Wholesaler</option>
        </select>

        <form onSubmit={handleEmailLogin}>
          <input
            type="email"
            placeholder="Email Address"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button type="submit" disabled={loading}>
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        {/* OTP LOGIN – pass selected role through sessionStorage */}
        <button
          className="otp-btn"
          onClick={() => {
            sessionStorage.setItem("login-role", loginRole);
            navigate("/otp-login");
          }}
        >
          Login with OTP
        </button>

        <div className="social-login">
          <p>Or continue with</p>

          <div className="social-icons">
            <img
              className="google-icon"
              src="https://cdn-icons-png.flaticon.com/512/2991/2991148.png"
              alt="Google"
              onClick={handleGoogleLogin}
            />
          </div>
        </div>

        <p className="signup">
          Don't have an account? <a href="/signup">Sign up</a>
        </p>
      </div>
    </div>
  );
};

export default Login;
