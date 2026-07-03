// src/pages/OAuthCallback.js
import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { useAuth } from "../context/AuthContext";

const OAuthCallback = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth(); // we will add setUser into AuthContext

  useEffect(() => {
    const checkSession = async () => {
      // Supabase automatically completes OAuth login here
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error(error);
        alert("OAuth login failed");
        navigate("/login");
        return;
      }

      if (data?.session?.user) {
        // Save user inside AuthContext
        setUser(data.session.user);

        // Optional: Save to localStorage
        localStorage.setItem("user", JSON.stringify(data.session.user));

        navigate("/");
      }
    };

    checkSession();
  }, [navigate, setUser]);

  return (
    <div style={{ textAlign: "center", marginTop: "40px" }}>
      Completing login, please wait...
    </div>
  );
};

export default OAuthCallback;

