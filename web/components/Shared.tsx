import { useEffect, useRef, type ReactNode } from 'react';
import { hong3 } from '../../engine/hong3';

const paths = {
  back: 'M15 5l-7 7 7 7',
  book: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  group: 'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M18 5q5 3 0 6m2 4q2 1 2 5',
  play: 'M6 4l13 8-13 8Z',
  close: 'M6 6l12 12M18 6 6 18',
  log: 'M4 5h16M4 12h16M4 19h11',
  bot: 'M12 7V3H9M3 10q0-3 3-3h12q3 0 3 3v7q0 3-3 3H6q-3 0-3-3ZM9 12v3m6-3v3',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="icon" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} fill={name === 'play' ? 'currentColor' : 'none'}/>
  </svg>;
}

export function Modal({ title, close, children }: { title: string; close?: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={dialog} aria-label={title}
    onCancel={e => { e.preventDefault(); close?.(); }}
    onClick={e => { if (e.target === dialog.current) close?.(); }}>
    <section className="sheet">
      <h2>{title}</h2>
      {close && <button className="close" onClick={close} aria-label="关闭"><Icon name="close"/></button>}
      {children}
    </section>
  </dialog>;
}

export function Rules({ close }: { close: () => void }) {
  return <Modal title="捣红三怎么玩" close={close}>
    <div className="rules">{hong3.meta.rules.map((rule, i) =>
      <p key={rule}><strong>{['发牌与先手', '阵营与亮明', '单牌大小', '怎么压牌', '轮次与胜负'][i]}</strong>{rule}</p>)}
      <p><strong>组局与结算</strong>同桌再来一局，从上一局最先脱局的人的下家发牌。每步默认限时 20 秒，超时或离线由电脑代打。三、四人计分待定，试算分只供参考，不累计。</p>
      <p><a href="/DeskPark.LICENSE" target="_blank" rel="noreferrer">DeskPark · MIT 许可</a></p>
    </div>
  </Modal>;
}
