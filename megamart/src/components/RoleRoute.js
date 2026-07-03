import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const RoleRoute = ({ children, allow }) => {
  const { user } = useAuth();

  // Not logged in → redirect to login
  if (!user) return <Navigate to="/login" />;

  // Read role from Supabase metadata
  const role = user.user_metadata?.role;

  // If somehow missing role → send home
  if (!role) return <Navigate to="/" />;

  // If allowed roles does NOT include this user role → block
  if (!allow.includes(role)) return <Navigate to="/" />;

  // Authorized → allow route
  return children;
};

export default RoleRoute;

