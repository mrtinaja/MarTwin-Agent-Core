import { useEffect, useState, type CSSProperties } from 'react';

const fonts = ['Manrope, sans-serif','Georgia, serif','system-ui, sans-serif','monospace'];
const palettes = [
  ['#000000','#082c34','#29e5f5','#ffffff'],
  ['#ffffff','#ffffff','#00cee5','#000000'],
  ['#242132','#38334c','#ffb592','#fff5ee'],
  ['#172921','#244536','#c7e88c','#f6faef']
];
const defaults = {font:0, layout:0, colors:[] as string[]};
export function useAppearance(user:string, dark:boolean) {
  const key = 'martwin-style-'+user;
  const [prefs,set] = useState(defaults);
  const [error,warn] = useState(false);
  useEffect(()=>{
    set(defaults);
    try {
      const p=JSON.parse(localStorage.getItem(key)||'null');
      if(p && fonts[p.font] && [0,1,2].includes(p.layout) && Array.isArray(p.colors) &&
        [0,4].includes(p.colors.length) && p.colors.every((s:string)=>/^#[0-9a-f]{6}$/i.test(s))) set(p);
    } catch { warn(true); }
  },[key]);
  function update(p:Partial<typeof defaults>) {
    const value={...prefs,...p};
    set(value);
    try { localStorage.setItem(key,JSON.stringify(value)); warn(false); } catch { warn(true); }
  }
  const colors=prefs.colors.length?prefs.colors:palettes[dark?0:1];
  const [bg,surface,accent,ink]=colors;
  const style = {fontFamily:fonts[prefs.font],...(prefs.colors.length?{
    '--bg':bg,'--bg-2':bg,'--surface':surface,'--surface-2':'color-mix(in srgb,var(--surface),var(--bg) 42%)',
    '--surface-3':'color-mix(in srgb,var(--surface),var(--text) 10%)',
    '--text':ink,'--text-2':ink,'--muted':'color-mix(in srgb,var(--text),var(--surface) 16%)',
    '--muted-2':'var(--muted)','--accent':accent,'--accent-2':accent,'--accent-soft':'var(--surface-3)',
    '--accent-line':accent+'66','--border':ink+'44','--border-2':ink+'26','--ai':accent,'--human':ink,
    '--on-accent':Number.parseInt(accent.slice(1,3),16)*.299+Number.parseInt(accent.slice(3,5),16)*.587+Number.parseInt(accent.slice(5),16)*.114>140?'#101519':'#ffffff'
  }:{})} as CSSProperties;
  const editor=<details className="studio">
    <summary>Personalizar</summary>
    <section>
      <label>Tipografía de la app<select value={prefs.font} onChange={e=>update({font:+e.target.value})}>
        {['Manrope','Georgia','Sistema','Monoespaciada'].map((name,i)=><option key={name} value={i}>{name}</option>)}
      </select></label>
      <label>Disposición de Inicio<select value={prefs.layout} onChange={e=>update({layout:+e.target.value})}>
        {['Agenda doble','Correo primero','Una columna','Asistente primero'].map((name,i)=><option key={name} value={i}>{name}</option>)}
      </select></label>
      <div className="swatches">{palettes.map((p,i)=><button key={i} onClick={()=>update({colors:p})} aria-pressed={colors.join()===p.join()}>
        <span>{p.map(c=><i key={c} style={{background:c}}/>)}</span>{['Órbita','Papel','Ciruela','Bosque'][i]}</button>)}</div>
      <div className="swatches">{colors.map((c,i)=><label key={i}><input type="color" value={c} onChange={e=>update({colors:colors.map((v,j)=>i===j?e.target.value:v)})}/>{['Fondo','Paneles','Acento','Texto'][i]}</label>)}</div>
      <button className="btn" onClick={()=>update(defaults)}>Restablecer diseño</button>
      <small>{error?'No se pudo guardar en este navegador.':'Se guarda en este navegador.'}</small>
    </section>
  </details>;
  return {style,editor,layout:prefs.layout,clearPalette:()=>update({colors:[]})};
}
