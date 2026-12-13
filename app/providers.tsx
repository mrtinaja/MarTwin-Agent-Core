// app/providers.tsx
"use client";

import { SessionProvider } from "next-auth/react";
import { installKeyHeaders } from "@/lib/clientKeys";

// Las claves que el usuario cargó en "Claves" viajan con cada pedido a /api.
installKeyHeaders();

// 🟢 Exportación NOMBRADA (con export antes de la function)
export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}