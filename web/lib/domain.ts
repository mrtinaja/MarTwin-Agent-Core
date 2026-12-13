import { z } from 'zod';

export const sections = ['Requerimientos', 'Trabajo', 'QA', 'Conocimiento', 'Prompts'] as const;
export const workspaceSchema = z.object({
  documents: z.array(z.object({ id: z.string().uuid(), title: z.string().min(1).max(120), section: z.enum(sections), content: z.string().max(20000) })).max(100),
  tasks: z.array(z.object({ id: z.string().uuid(), title: z.string().min(1).max(160), status: z.enum(['Pendiente', 'En curso', 'Hecho']) })).max(200)
});
export type Workspace = z.infer<typeof workspaceSchema>;
export const seed: Workspace = {
  documents: [
    { id: '00000000-0000-4000-8000-000000000001', title: 'Portal de reservas · Alcance', section: 'Requerimientos', content: '# Proyecto ficticio: Órbita\nCrear un portal de reservas de salas.\n\nCriterios de aceptación:\n- Mostrar horarios disponibles.\n- Evitar reservas superpuestas.\n- Confirmar cada reserva por correo.\n- Permitir cancelar hasta una hora antes.' },
    { id: '00000000-0000-4000-8000-000000000002', title: 'Plan de implementación', section: 'Trabajo', content: '1. Diseñar el modelo de salas y reservas.\n2. Implementar API con validación de disponibilidad.\n3. Construir calendario accesible.\n4. Verificar concurrencia y cancelaciones.' },
    { id: '00000000-0000-4000-8000-000000000003', title: 'Checklist de calidad', section: 'QA', content: '- Dos solicitudes simultáneas no reservan el mismo horario.\n- Una reserva cancelada libera la sala.\n- Los errores son legibles.\n- Navegación completa con teclado.' },
    { id: '00000000-0000-4000-8000-000000000004', title: 'Decisión de arquitectura', section: 'Conocimiento', content: 'Next.js para interfaz y API de servidor. PostgreSQL para persistencia. Autenticación OAuth. Los secretos nunca forman parte del código del navegador.' },
    { id: '00000000-0000-4000-8000-000000000005', title: 'Revisión técnica', section: 'Prompts', content: 'Revisá los requerimientos seleccionados. Identificá ambigüedades, riesgos técnicos y pruebas de aceptación. No inventes decisiones faltantes.' }
  ],
  tasks: [
    { id: '00000000-0000-4000-8000-000000000006', title: 'Definir criterios de aceptación', status: 'Hecho' },
    { id: '00000000-0000-4000-8000-000000000007', title: 'Implementar validación de disponibilidad', status: 'En curso' },
    { id: '00000000-0000-4000-8000-000000000008', title: 'Probar reservas concurrentes', status: 'Pendiente' }
  ]
};
export function demoReply(question: string, documents: Workspace['documents']) {
  const context = documents.map(d => `${d.title}\n${d.content}`).join('\n\n');
  return `Recorrido de demostración · respuesta sin modelo IA\n\nConsulta: ${question}\n\nContexto seleccionado:\n${context || 'No seleccionaste documentos.'}\n\nPróximo paso sugerido: revisar los criterios de aceptación, implementar una tarea y verificarla con QA. Para obtener análisis generados por IA, ingresá a tu espacio privado y conectá un proveedor en Conexiones.`;
}
