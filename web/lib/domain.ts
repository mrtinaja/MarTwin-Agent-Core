import { z } from 'zod';

export const sections = ['Proyectos', 'Clientes', 'Procesos', 'Conocimiento', 'Plantillas'] as const;
export const workspaceSchema = z.object({
  documents: z.array(z.object({ id: z.string().uuid(), title: z.string().min(1).max(120), section: z.enum(sections), content: z.string().max(20000) })).max(100),
  tasks: z.array(z.object({ id: z.string().uuid(), title: z.string().min(1).max(160), status: z.enum(['Pendiente', 'En curso', 'Hecho']) })).max(200)
});
export type Workspace = z.infer<typeof workspaceSchema>;
export const seed: Workspace = {
  documents: [
    { id: '00000000-0000-4000-8000-000000000001', title: 'Campaña de verano · Brief', section: 'Proyectos', content: '# Campaña de verano · Proyecto ficticio\n\nObjetivo: presentar la nueva línea de productos antes de fin de año.\nPúblico: clientes actuales y nuevas cuentas del sector gastronómico.\nEntregables:\n- Piezas para redes (6).\n- Correo de anuncio.\n- Página de destino.\n\nFechas: aprobación el 18/12, publicación el 22/12.' },
    { id: '00000000-0000-4000-8000-000000000002', title: 'Guía de marca · Resumen', section: 'Clientes', content: 'Paleta: verde profundo, arena y un acento cálido.\nTipografía: Inter para interfaz, serif editorial para títulos largos.\nTono: claro, cercano, sin tecnicismos.\nLogo: dos marcas enfrentadas y un punto que las conecta. No deformar ni cambiar el orden.' },
    { id: '00000000-0000-4000-8000-000000000003', title: 'Presupuesto 2026 · Notas', section: 'Procesos', content: 'Proveedores aprobados: Estudio Norte (diseño), Imprenta Sur (impresión).\nGastos fijos mensuales: herramientas y hosting.\nAprobaciones: toda factura mayor a $500.000 requiere revisión de administración.\nRevisión mensual: primer lunes de cada mes.' },
    { id: '00000000-0000-4000-8000-000000000004', title: 'Reunión con Estudio Norte', section: 'Conocimiento', content: 'Asistentes: Laura Méndez, Estudio Norte, Martín.\nTemas: ajustes de identidad, plazos de impresión y factura 0042.\nDecisiones: se aprueba la variante B del logotipo; la factura se revisa antes del viernes.\nPróximo paso: enviar el archivo final y confirmar la fecha de entrega.' },
    { id: '00000000-0000-4000-8000-000000000005', title: 'Plantilla · Respuesta a propuesta', section: 'Plantillas', content: 'Hola [nombre]:\n\nGracias por la propuesta. Revisamos la versión [número] y nos parece bien el enfoque. Confirmamos [decisión] y proponemos avanzar con [próximo paso] antes del [fecha].\n\nSi te parece, lo cerramos en la reunión del [día y hora].\n\nSaludos,\n[tu nombre]' }
  ],
  tasks: [
    { id: '00000000-0000-4000-8000-000000000006', title: 'Confirmar horario de la reunión', status: 'Hecho' },
    { id: '00000000-0000-4000-8000-000000000007', title: 'Enviar propuesta a Laura', status: 'En curso' },
    { id: '00000000-0000-4000-8000-000000000008', title: 'Revisar factura 0042', status: 'Pendiente' },
    { id: '00000000-0000-4000-8000-000000000009', title: 'Aprobar campaña de verano', status: 'Pendiente' }
  ]
};
export function demoReply(question: string, documents: Workspace['documents']) {
  const context = documents.map(d => `${d.title}\n${d.content}`).join('\n\n');
  return `Recorrido de demostración · respuesta sin modelo IA\n\nConsulta: ${question}\n\nContexto seleccionado:\n${context || 'No seleccionaste documentos.'}\n\nPróximo paso sugerido: ordenar los pendientes de la semana y preparar la respuesta con el contexto del brief. Para obtener respuestas generadas por IA, ingresá a tu espacio privado y conectá un proveedor en Ajustes → Asistente.`;
}
