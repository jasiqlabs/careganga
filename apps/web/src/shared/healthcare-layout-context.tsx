"use client";

import { createContext, useContext, type ReactNode } from "react";

const HealthNetworkLayoutContext = createContext(false);

export function HealthNetworkLayoutProvider({ children }: { children: ReactNode }) {
  return (
    <HealthNetworkLayoutContext.Provider value={true}>
      {children}
    </HealthNetworkLayoutContext.Provider>
  );
}

export function useInsideHealthNetworkLayout(): boolean {
  return useContext(HealthNetworkLayoutContext);
}
