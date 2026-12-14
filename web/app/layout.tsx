import type { Metadata } from 'next';
import './globals.css';
import './orbita.css';
export const metadata: Metadata = { title: 'MarTwin · Tu día, en un solo lugar', description: 'Calendario, correo, archivos y pendientes con un asistente que conoce tu contexto.' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="es"><body>{children}</body></html>; }
