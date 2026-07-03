// src/pages/Profile.js
import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../supabaseClient";
import { useNavigate } from "react-router-dom";

const Profile = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);

  useEffect(() => {
    if (!user) return navigate("/login");

    const loadDetails = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (!error) setDetails(data);
      setLoading(false);
    };

    loadDetails();
  }, [user]);

  if (loading) return <div style={{ padding: 40 }}>Loading…</div>;

  return (
    <div style={{ padding: 40 }}>
      <h1>Your Profile</h1>

      <div
        style={{
          marginTop: 20,
          background: "white",
          padding: 20,
          borderRadius: 12,
          maxWidth: 400,
          boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
        }}
      >
        <p><b>Name:</b> {details?.name}</p>
        <p><b>Email:</b> {user.email}</p>
        <p><b>Phone:</b> {details?.phone}</p>
        <p><b>Role:</b> {details?.role}</p>

        <button
          style={{
            marginTop: 20,
            padding: "10px 16px",
            background: "#1976d2",
            color: "white",
            border: "none",
            borderRadius: 6,
            cursor: "pointer"
          }}
          onClick={() => alert("Editing coming soon!")}
        >
          Edit Profile
        </button>
      </div>
    </div>
  );
};

export default Profile;
