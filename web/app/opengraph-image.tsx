import { ImageResponse } from 'next/og';

export const alt = 'MarTwin · Tu día, en un solo lugar';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  const chips = ['Agenda', 'Gmail', 'Asistente IA', 'Contexto de trabajo'];
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '80px', color: '#e8fbff',
      background: 'radial-gradient(circle at 75% 30%, #1fb5c9 0%, #0b4a57 35%, #04161c 75%)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
        <div style={{ width: 84, height: 84, borderRadius: 42, background: 'radial-gradient(circle, #e9fdff 0%, #3ee0f0 45%, #0c7f90 100%)', display: 'flex' }} />
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>MarTwin</div>
      </div>
      <div style={{ fontSize: 46, marginTop: 34, maxWidth: 900 }}>Tu día, en un solo lugar.</div>
      <div style={{ fontSize: 28, marginTop: 16, color: '#a9dfe8', maxWidth: 950 }}>Reuniones, correo y un asistente de IA que sabe en qué estás trabajando.</div>
      <div style={{ display: 'flex', gap: 14, marginTop: 46 }}>
        {chips.map(c => <div key={c} style={{ display: 'flex', fontSize: 24, padding: '10px 22px', borderRadius: 30, border: '2px solid rgba(160,240,250,.5)', background: 'rgba(4,22,28,.45)' }}>{c}</div>)}
      </div>
    </div>,
    size
  );
}
