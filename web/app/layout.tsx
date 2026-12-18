import type { Metadata } from 'next';
import './globals.css';
import './orbita.css';
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || 'https://martwin.onrender.com'),
  title: 'MarTwin · Tu día, en un solo lugar',
  description: 'Calendario, correo, archivos y pendientes con un asistente que conoce tu contexto.',
  openGraph: { type: 'website', siteName: 'MarTwin', title: 'MarTwin · Tu día, en un solo lugar', description: 'Reuniones, correo y un asistente de IA que sabe en qué estás trabajando.', locale: 'es_AR' },
  twitter: { card: 'summary_large_image' }
};
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="es"><body>{children}</body></html>; }
