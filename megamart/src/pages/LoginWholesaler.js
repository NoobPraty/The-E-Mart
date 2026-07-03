import React, { useState } from "react";
import "../styles/login.css";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../supabaseClient";

const LoginWholesaler = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
const handleLogin = async (e) => {
  e.preventDefault();
  setLoading(true);

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    // Fetch profile (to verify role)
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, name")
      .eq("id", data.user.id)
      .maybeSingle();

    if (!profile || profile.role !== "wholesaler") {
      alert("This account is not registered as a wholesaler.");
      setLoading(false);
      return;
    }

    // Build updated user with correct metadata
    const updatedUser = {
      ...data.user,
      user_metadata: {
        ...(data.user.user_metadata || {}),
        role: "wholesaler",
        name: profile.name,
      },
    };

    // Pass the fixed user into context
    setUser(updatedUser);

    // Redirect to wholesaler dashboard
    navigate("/wholesaler");
  } catch (err) {
    console.error("Wholesaler login error:", err);
    alert(err.message || "Login failed");
  }

  setLoading(false);
};


  return (
    <div className="login-page">
      <div className="login-container">
        <h1>Wholesaler Login</h1>

        <form onSubmit={handleLogin}>
          <input
            type="email"
            placeholder="Email Address"
            value={email}
            required
            onChange={(e) => setEmail(e.target.value)}
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            required
            onChange={(e) => setPassword(e.target.value)}
          />

          <button type="submit" disabled={loading}>
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="signup">
          Don’t have a wholesaler account? <a href="/signup">Sign Up</a>
        </p>
      </div>
    </div>
  );
};

export default LoginWholesaler;
