"use client";

import { createContext, ReactNode, useContext } from "react";
import type { AuthIdentity } from "@/types/auth";

const AuthContext = createContext<AuthIdentity | null>(null);

export function AuthProvider({
  identity,
  children,
}: {
  identity: AuthIdentity | null;
  children: ReactNode;
}) {
  return <AuthContext.Provider value={identity}>{children}</AuthContext.Provider>;
}

export function useAuthIdentity() {
  return useContext(AuthContext);
}
