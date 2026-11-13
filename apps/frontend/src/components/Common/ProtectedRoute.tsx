import React from "react";
import { Navigate, useLocation } from "react-router-dom";

type Props = { children: React.ReactNode };

const ProtectedRoute: React.FC<Props> = ({ children }) => {
  const location = useLocation();
  const token =
    typeof window !== "undefined"
      ? localStorage.getItem("accessToken") || sessionStorage.getItem("accessTokenSession")
      : null;
  if (!token) {
    const redirect = `${location.pathname}${location.search}`;
    return <Navigate to={`/auth?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return children;
};

export default ProtectedRoute;
