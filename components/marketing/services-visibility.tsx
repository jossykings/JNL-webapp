"use client";

import { createContext, useContext, useState } from "react";

type ServicesVisibility = { visible: boolean; show: () => void };

const ServicesVisibilityContext = createContext<ServicesVisibility | null>(null);

export function ServicesVisibilityProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  return (
    <ServicesVisibilityContext.Provider value={{ visible, show: () => setVisible(true) }}>
      {children}
    </ServicesVisibilityContext.Provider>
  );
}

export function useServicesVisibility(): ServicesVisibility {
  const ctx = useContext(ServicesVisibilityContext);
  if (!ctx) {
    throw new Error("useServicesVisibility must be used within ServicesVisibilityProvider");
  }
  return ctx;
}