import React, { createContext, useContext, useEffect, useState } from "react";
import api from "./api";
import { notify } from "../ui/notifications/notify";
import { loader } from "../ui/loading/loaderContext";

type User = { id: string; email: string; role?: "USER" | "ADMIN"; name?: string; walletAddress?: string | null } | null;

const ACCESS_TOKEN_KEY = "accessToken";
const SESSION_ACCESS_TOKEN_KEY = "accessTokenSession";

const readStoredUser = (): User => {
  try {
    const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

const readStoredAccessToken = (): string | null => {
  const localToken = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (localToken) return localToken;
  return sessionStorage.getItem(SESSION_ACCESS_TOKEN_KEY);
};

const writeStoredAccessToken = (token: string, rememberMe: boolean) => {
  if (rememberMe) {
    localStorage.setItem(ACCESS_TOKEN_KEY, token);
    sessionStorage.removeItem(SESSION_ACCESS_TOKEN_KEY);
  } else {
    sessionStorage.setItem(SESSION_ACCESS_TOKEN_KEY, token);
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
};

const clearStoredAccessToken = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(SESSION_ACCESS_TOKEN_KEY);
};

type AuthContextValue = {
  user: User;
  signin: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signup: (
    email: string,
    password: string,
    name?: string,
    dateOfBirth?: string,
    phone?: string,
    rememberMe?: boolean,
    inviteCode?: string
  ) => Promise<void>;
  signout: () => void;
};

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined
);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User>(() => readStoredUser());

  useEffect(() => {
    const syncUserFromStorage = () => {
      setUser(readStoredUser());
    };

    const hydrateFromServer = async () => {
      const token = readStoredAccessToken();
      if (!token) return;
      try {
        const res = await api.get("/auth/me");
        const nextUser = res.data as User;
        if (nextUser) {
          localStorage.setItem("user", JSON.stringify(nextUser));
          sessionStorage.setItem("user", JSON.stringify(nextUser));
          setUser(nextUser);
        }
      } catch (e) {
        // ignore and fall back to stored user state
      }
    };

    syncUserFromStorage();
    hydrateFromServer();

    const onStorage = () => {
      syncUserFromStorage();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persistTokens = (accessToken: string, u?: any, rememberMe = true) => {
    writeStoredAccessToken(accessToken, rememberMe);
    if (u) {
      localStorage.setItem("user", JSON.stringify(u));
      sessionStorage.setItem("user", JSON.stringify(u));
    }
    setUser(u || readStoredUser());
  };

  const refreshUser = async () => {
    const token = readStoredAccessToken();
    if (!token) return;
    try {
      const res = await api.get("/auth/me");
      const nextUser = res.data as User;
      if (nextUser) {
        localStorage.setItem("user", JSON.stringify(nextUser));
        sessionStorage.setItem("user", JSON.stringify(nextUser));
        setUser(nextUser);
      }
    } catch (e) {
      // ignore and fall back to stored user state
    }
  };

  const signin = async (email: string, password: string, rememberMe = true) => {
    loader.show("Signing in...");
    try {
      const res = await api.post("/auth/login", { email, password });
      const data = res.data;
      if (data && data.accessToken) {
        persistTokens(data.accessToken, data.user, rememberMe);
        notify.success("Successfully signed in!");
      } else {
        throw new Error("Invalid login response");
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message || error?.message || "Sign in failed";
      notify.error(msg);
      throw error;
    } finally {
      loader.hide();
    }
  };

  const signup = async (
    email: string,
    password: string,
    name?: string,
    dateOfBirth?: string,
    phone?: string,
    rememberMe = true,
    inviteCode?: string
  ) => {
    loader.show("Signing up...");
    try {
      const res = await api.post("/auth/signup", {
        email,
        password,
        name,
        dateOfBirth,
        phone,
        inviteCode,
      });
      const data = res.data;
      if (data && data.accessToken) {
        persistTokens(data.accessToken, data.user, rememberMe);
        notify.success("Account created successfully!");
      } else {
        throw new Error("Invalid signup response");
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message || error?.message || "Sign up failed";
      notify.error(msg);
      throw error;
    } finally {
      loader.hide();
    }
  };

  const signout = async () => {
    loader.show("Signing out...");
    try {
      await api.post("/auth/logout");
      clearStoredAccessToken();
      localStorage.removeItem("user");
      sessionStorage.removeItem("user");
      setUser(null);
      notify.info("Signed out successfully");
      try {
        window.location.href = "/";
      } catch (e) {
        /* ignore */
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message || error?.message || "Sign out failed";
      notify.error(msg);
    } finally {
      loader.hide();
    }
  };

  return (
    <AuthContext.Provider value={{ user, signin, signup, signout }}>
      {children}
    </AuthContext.Provider>
  );
};

export async function refreshAuthUser() {
  const token = localStorage.getItem("accessToken") || sessionStorage.getItem("accessTokenSession");
  if (!token) return;
  try {
    const res = await api.get("/auth/me");
    const nextUser = res.data as User;
    if (nextUser) {
      localStorage.setItem("user", JSON.stringify(nextUser));
      sessionStorage.setItem("user", JSON.stringify(nextUser));
    }
  } catch (e) {
    // ignore and fall back to stored user state
  }
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export default AuthProvider;
