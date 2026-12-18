import { Fragment } from 'react';
import { parseChat, type Inline } from '../lib/chat-format';

function Spans({ parts }: { parts: Inline[] }) {
  return <>{parts.map((p, i) => {
    if (p.t === 'b') return <strong key={i}>{p.v}</strong>;
    if (p.t === 'i') return <em key={i}>{p.v}</em>;
    if (p.t === 'code') return <code key={i}>{p.v}</code>;
    if (p.t === 'link') return <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">{p.v}</a>;
    return <Fragment key={i}>{p.v}</Fragment>;
  })}</>;
}

export default function ChatText({ text }: { text: string }) {
  return <div className="chat-text">{parseChat(text).map((b, i) => {
    if (b.t === 'h') return <h4 key={i}><Spans parts={b.v} /></h4>;
    if (b.t === 'ul') return <ul key={i}>{b.items.map((it, j) => <li key={j}><Spans parts={it} /></li>)}</ul>;
    if (b.t === 'ol') return <ol key={i} start={b.start}>{b.items.map((it, j) => <li key={j}><Spans parts={it} /></li>)}</ol>;
    if (b.t === 'pre') return <pre key={i}>{b.v}</pre>;
    if (b.t === 'hr') return <hr key={i} />;
    return <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Spans parts={l} /></Fragment>)}</p>;
  })}</div>;
}
