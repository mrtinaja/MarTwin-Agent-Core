import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'MarTwin · Tu espacio de desarrollo', description: 'Requerimientos, documentos, tareas y asistencia técnica con el contexto de tu proyecto.' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="es"><body>{children}</body></html>; }
