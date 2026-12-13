// app/layout.tsx
import "./globals.css";
import { Providers } from "./providers"; // 🟢 Importación nombrada correcta
import Sidebar from "@/components/Sidebar";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                localStorage.removeItem('martwin-theme');
                document.documentElement.classList.toggle('dark', localStorage.getItem('martwin-theme') === 'dark');
              } catch (_) {}
            `,
          }}
        />
      </head>
      <body>
        <Providers>
          <div className="flex h-screen overflow-hidden">
            <Sidebar />
            <main className="min-w-0 flex-1 overflow-y-auto pt-14 md:pt-0">
              {children}
            </main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
