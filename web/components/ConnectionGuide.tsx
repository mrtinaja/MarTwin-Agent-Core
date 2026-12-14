'use client';

import { useEffect, useRef, useState } from 'react';

type Props = {
  open: boolean; googleConnected: boolean; aiConnected: boolean;
  authConfigured: boolean; privateMode: boolean;
  onClose: () => void; onGoogle: () => void; onAi: () => void;
};

export default function ConnectionGuide(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    if (props.open && dialog && !dialog.open) { setClosing(false); dialog.showModal(); }
    if (!props.open && dialog?.open) dialog.close();
  }, [props.open]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function close() {
    if (closing) return;
    setClosing(true);
    timer.current = setTimeout(() => { ref.current?.close(); props.onClose(); setClosing(false); }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160);
  }
  return <dialog className={`connection-dialog ${closing ? 'closing' : ''}`} ref={ref} aria-labelledby="connection-title" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="connection-dialog-content">
      <button className="icon-btn connection-dismiss" aria-label="Cerrar conexiones" onClick={close}>×</button>
      <span className="orbit-eyebrow">TU ESPACIO · TUS CONEXIONES</span>
      <h2 id="connection-title">Que tu día cobre vida.</h2>
      <p>Conectá tu correo para traer mensajes y calendario. Sumá una IA para resumir, ordenar ideas y preparar respuestas.</p>
      <div className="connection-choice"><img src="/brands/gmail.png" width="32" height="32" alt="Gmail" /><div><span>Gmail y calendario</span><small>{props.googleConnected ? 'Google conectado a tu espacio.' : 'Autorizás los permisos desde tu cuenta de Google.'}</small></div><button className="btn primary" disabled={!props.authConfigured} onClick={() => { props.onGoogle(); }}>{props.googleConnected ? 'Revisar' : 'Conectar'}</button></div>
      <div className="connection-choice"><div className="connection-ai-marks"><img src="/brands/openai.svg" width="25" height="25" alt="OpenAI" /><img src="/brands/gemini.svg" width="25" height="25" alt="Gemini" /></div><div><span>Tu asistente de IA</span><small>{props.aiConnected ? 'Tu proveedor está guardado.' : 'OpenAI o Gemini, con tu propia clave.'}</small></div><button className="btn" onClick={() => { props.onAi(); close(); }}>{props.aiConnected ? 'Revisar' : 'Configurar'}</button></div>
      <p className="connection-disclaimer">{!props.authConfigured ? 'El acceso con Google todavía no está configurado en este entorno.' : !props.privateMode ? 'Ingresá con Google para guardar tus conexiones en tu espacio privado.' : 'Podés conectar cada servicio por separado. Solo vos autorizás el acceso.'}</p>
      <button className="connection-later" onClick={close}>{props.privateMode ? 'Continuar en mi espacio' : 'Explorar con datos de ejemplo'} →</button>
    </div>
  </dialog>;
}
