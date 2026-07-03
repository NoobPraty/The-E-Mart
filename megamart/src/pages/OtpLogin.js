// src/pages/OtpLogin.js
import React, { useState } from "react";
import { supabase } from "../supabaseClient";
import "../styles/login.css";
import { useNavigate } from "react-router-dom";

const OtpLogin = () => {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const redirectByRole = (role) => {
    if (role === "retailer") navigate("/retailer");
    else if (role === "wholesaler") navigate("/wholesaler");
    else navigate("/");
  };

  // SEND OTP
  const sendOtp = async () => {
    if (!phone) return alert("Enter phone number (e.g. +91XXXXXXXXXX)");

    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    setLoading(false);

    if (error) return alert(error.message);

    setSent(true);
    alert("OTP sent!");
  };

  // VERIFY OTP
  const verifyOtp = async () => {
    if (!otp) return alert("Enter OTP");

    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      phone,
      token: otp,
      type: "sms",
    });
    setLoading(false);

    if (error) {
      alert(error.message);
      return;
    }

    alert("Login successful!");

    // read the role that was chosen on the login screen
    const chosenRole = sessionStorage.getItem("login-role") || "customer";
    sessionStorage.removeItem("login-role");

    redirectByRole(chosenRole);
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#8effdb",
      }}
    >
      <div className="login-container" style={{ width: 360, padding: 32 }}>
        <h2>{sent ? "Enter OTP" : "Phone OTP Login"}</h2>

        {!sent ? (
          <>
            <input
              type="text"
              placeholder="Phone Number e.g. +91XXXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <button onClick={sendOtp} disabled={loading}>
              {loading ? "Sending..." : "Send OTP"}
            </button>
          </>
        ) : (
          <>
            <input
              type="text"
              placeholder="Enter 6-digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              maxLength={6}
            />
            <button onClick={verifyOtp} disabled={loading}>
              {loading ? "Verifying..." : "Verify OTP"}
            </button>

            {/* ✅ your “Change Phone Number” back */}
            <button
              onClick={() => {
                setSent(false);
                setOtp("");
              }}
              style={{
                marginTop: 12,
                background: "none",
                border: "none",
                color: "#007bff",
                cursor: "pointer",
              }}
            >
              Change Phone Number
            </button>
          </>
        )}

        <p style={{ marginTop: 16 }}>
          Want to login with Email? <a href="/login">Go Back</a>
        </p>
      </div>
    </div>
  );
};

export default OtpLogin;






