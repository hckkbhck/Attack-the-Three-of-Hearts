import { useEffect, useMemo, useRef, useState } from 'react';
import { legalPlays, validateMove, type Action, type View } from '../engine/hong3';
import { pattern, isHeartThree } from '../engine/hong3/cards';
import type { TableSeat } from '../engine/core/table';
import { EMOTES, type PlayLogLine } from '../protocol';
import { online } from './online';
import { Hand, CardRow } from './components/Hand';
import { PlayingCard } from './components/PlayingCard';
import { Icon, Modal, Rules } from './components/Shared';
import { Portrait } from './components/Portrait';

interface Props {
  view: View;
  log: PlayLogLine[];
  seats: TableSeat[];
  matchNo: number;
  auto: boolean;
  code?: string;
  reaction?: string;
  deadline?: number;
  act: (action: Action) => string | null | void;
  setAuto: (auto: boolean) => void;
  again?: () => void;
  leave: () => void;
}

const statsKey = 'hong3.stats.v1';
export function readStats(): { games: number; wins: number } {
  try {
    const value = JSON.parse(localStorage.getItem(statsKey) || 'null');
    if (Number.isSafeInteger(value?.games) && Number.isSafeInteger(value?.wins)) return value;
  } catch { /* 禁用本地存储时仍可玩 */ }
  return { games: 0, wins: 0 };
}

function Result({ view: v, seats, again, leave, code, matchNo }: Props) {
  const won = (i: number) => v.winner !== 'draw' && v.redSeats!.includes(i) === (v.winner === 'red');
  const mine = v.seat === null ? null : won(v.seat);
  const recorded = useRef(false);
  useEffect(() => {
    if (recorded.current || mine === null) return;
    recorded.current = true;
    try {
      const key = code + '-' + matchNo;
      if (code && sessionStorage.getItem('hong3.last') === key) return;
      const stats = readStats();
      localStorage.setItem(statsKey, JSON.stringify({ games: stats.games + 1, wins: stats.wins + Number(mine) }));
      if (code) sessionStorage.setItem('hong3.last', key);
    } catch { /* 不影响结算 */ }
  }, [code, matchNo, mine]);
  return <Modal title={v.winner === 'draw' ? '平局' : mine === null ? '本局结束' : mine ? '你们赢了！' : '惜败，再接再厉'}>
    <section data-testid="result" className="result">
      {v.winner === 'draw' ? <p>首位脱局者所在阵营尚未全员脱局，全员零分</p> : <p>{v.winner === 'red' ? '红桃三阵营' : '普通阵营'}全员脱局，获得胜利</p>}
      <table>
        <thead><tr><th>玩家</th><th>阵营</th><th>脱局</th><th>{seats.length === 5 ? '本局分' : '试算分'}</th></tr></thead>
        <tbody>{seats.map((s, i) => <tr key={i} className={won(i) ? 'won' : ''}>
          <td>{i === v.seat ? '我' : s.name}</td>
          <td>{v.redSeats!.includes(i) ? (v.redSeats!.length === 1 && v.diamond === i ? '♥3 ♦3' :
            i === v.diamond ? '♦3' : '♥3') : '普通'}</td>
          <td>{v.finish.includes(i) ? '第 ' + (v.finish.indexOf(i) + 1) + ' 位' : '余 ' + v.counts[i] + ' 张'}</td>
          <td>{won(i) ? '+' : ''}{v.scores![i]}</td>
        </tr>)}</tbody>
      </table>
      {seats.length === 5 ? <p>败方未脱局人数为基础分，♥3 算两人。全队同加或同扣，♥3 得失翻倍。双三单打胜得 8 分，其余各扣 2 分，败扣 4 分，其余各得 1 分。平局全零。</p> : <details><summary>积分公式待定，试算分不累计</summary>
        双方每对玩家单独结算。♥3、♦3、普通玩家的权重分别为 3、2、1，双三同人取 3。
        权重相乘后，胜方更早脱局乘 3，否则乘 2。胜方加分，负方等额扣分。
      </details>}
      {!again && <p>等待房主开始下一局…</p>}
      <div className="actions">
        <button className="secondary" onClick={leave}>返回大厅</button>
        {again && <button className="primary" onClick={again}>再来一局</button>}
      </div>
    </section>
  </Modal>;
}

function Clock({ deadline }: { deadline: number }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  return <b className="clock">{Math.max(0, Math.ceil((deadline - now) / 1000))} 秒</b>;
}

function identity(v: View, i: number) {
  return (v.heart === i ? '♥3' : '') + (v.diamond === i ? '♦3' : '');
}

function Opponent({ v, idx, player }: { v: View; idx: number; player: TableSeat }) {
  const pos = v.finish.indexOf(idx);
  const mark = identity(v, idx);
  return <div className={'opponent' + (idx === v.turn ? ' current' : '') + (pos >= 0 ? ' done' : '')}>
    <div className="face"><Portrait seat={idx}/></div>
    <div className="opData">
      <strong>{player.name}</strong>
      <div className="opCount">
        {pos >= 0 ? '第' + (pos + 1) + '位脱局' : <><PlayingCard faceDown w="13px"/>{v.counts[idx]} 张</>}
        {player.connected === false ? ' · 离线' : player.auto ? ' · 托管' : ''}
      </div>
    </div>
    {mark && <b className="badge">{mark}</b>}
  </div>;
}

export function Board(props: Props) {
  const { view: v, seats, code, act, auto, setAuto, leave, log, matchNo, reaction, deadline } = props;
  const [dialog, setDialog] = useState<'exit' | 'rules' | 'log' | null>(null);
  const [selected, select] = useState(new Set<number>());
  const [error, setError] = useState('');
  const [recent, remember] = useState(v.last);
  const me = v.seat;
  const n = seats.length;
  const out = me !== null && v.finish.includes(me);
  const myTurn = me === v.turn && !v.winner && !auto;
  const eligible = me !== null && !out && !auto;
  const choices = useMemo(() => myTurn ? legalPlays(v) : [], [v, myTurn]);
  const ids = [...selected];
  const issue = validateMove(v, { type: 'play', ids });
  const name = (i: number) => i === me ? '你' : seats[i].name;
  const canPass = myTurn && !!v.last;
  const teamRed = me !== null && (v.hand.some(isHeartThree) || me === v.heart || me === v.diamond);
  const others = Array.from({ length: n - Number(me !== null) },
    (_, i) => ((me ?? n) + n - i - 1) % n);
  useEffect(() => {
    if (v.last) remember(v.last);
    if (auto || [...selected].some(id => !v.hand.some(c => c.id === id))) {
      if (selected.size) select(new Set());
    }
  }, [v, auto, selected]);
  const last = v.last || recent;
  const combo = last && pattern(last.cards, n);
  const label = combo?.kind === 'single' ? '单张' : combo?.kind === 'pair' ? '对子' :
    combo?.tier === 3 ? '双王' : '炸弹';
  const lastEvent = log.at(-1);
  const hint = () => {
    if (!choices.length) return;
    const index = choices.findIndex(play => play.length === ids.length && play.every(id => selected.has(id)));
    select(new Set(choices[(index + 1) % choices.length]));
    setError('');
  };
  const submit = (action: Action) => {
    const err = act(action);
    setError(err || '');
    if (!err) select(new Set());
  };
  const status = v.opening ? '首手必须包含 ♥5' : !v.last ? '新一轮，自由出牌' :
    myTurn && !choices.length ? '没有能压过的牌，请点「不出」' :
    lastEvent?.text === '不出' && lastEvent.seat !== null ? name(lastEvent.seat) + ' 不出' : '';
  const close = () => setDialog(null);
  return <main className="table" data-testid="table">
    <header>
      <button className="tool" aria-label="离开牌桌" onClick={() => setDialog('exit')}><Icon name="back"/></button>
      <span className="match">{code ? '房间 ' + code : n + ' 人 · 人机'}<span> · 第 {matchNo} 局</span></span>
      <nav>
        <button className="tool" onClick={() => setDialog('log')}><Icon name="log"/>牌谱</button>
        <button className="tool" onClick={() => setDialog('rules')}><Icon name="book"/>规则</button>
        {me !== null && !out && <button className={'tool' + (auto ? ' on' : '')} onClick={() => setAuto(!auto)}>
          <Icon name="bot"/>{auto ? '取消托管' : '托管'}</button>}
      </nav>
    </header>
    <section className="felt">
      <div className="opponents">
        {others.map(i => <Opponent key={i} v={v} idx={i} player={seats[i]}/>)}
      </div>
      <div className="center">
        <div className="round">第 {v.round} 轮　·　{v.heart === null ? '♥3 未亮明' : name(v.heart) + ' 亮出 ♥3'}</div>
        {last ? <div className={'trick' + (!v.last ? ' past' : '')}>
          <CardRow key={last.cards.map(c => c.id).join('-')} cards={last.cards}/>
          <span>{!v.last && '上轮 · '}{name(last.seat)} · {label}</span>
        </div> : <div className="opening">♥5</div>}
        <div className="turn" aria-live="polite">
          {reaction || (auto && me === v.turn ? '电脑代打中' : '轮到' + name(v.turn) + '出牌')}
          {!!deadline && <Clock deadline={deadline}/>}
        </div>
      </div>
    </section>
    <section className="player">
      <div className="notice" role="status">
        {error || (myTurn && selected.size && issue ? issue : status)}
      </div>
      {eligible && <div className="controls">
        <button className="secondary" disabled={!canPass} onClick={() => submit({ type: 'pass' })}>不出</button>
        <button className="secondary" disabled={!myTurn || !choices.length} onClick={hint}>提示</button>
        <button className="primary" disabled={!myTurn || !!issue}
          onClick={() => submit({ type: 'play', ids })}>出牌</button>
      </div>}
      {auto && !out && <p className="spectate">已托管，电脑会替你出牌</p>}
      {out && code && <div className="controls emotes">
        {EMOTES.map((emote,i) => <button key={emote} title={['加油','小心炸弹','谨慎','向上','快走','不出'][i]}
          onClick={() => online.send({ t: 'emote', emote })}>{emote}</button>)}
      </div>}
      {me !== null && !out && <Hand cards={v.hand} selected={selected} onChange={select} disabled={!eligible}/>}
      <div className="myInfo">
        {me !== null ? <>
          <Portrait seat={me}/><b>我</b>{out ? '已脱局' : v.hand.length + ' 张'}
          <span>{teamRed ? '红桃三阵营' : '普通阵营'}</span>
          {identity(v, me) && <b className="badge">{identity(v, me)} 已亮</b>}
        </> : '正在观战'}
      </div>
    </section>
    {!v.winner && dialog === 'rules' && <Rules close={close}/>}
    {!v.winner && dialog === 'log' && <Modal title="出牌记录" close={close}>
      <p>从{name(v.dealer)}开始发牌，按逆时针出牌。最新记录在上方。</p>
      <ol className="log">{log.length ? [...log].reverse().map((l, i) =>
        <li key={i}><b>{l.seat === null ? '牌桌' : name(l.seat)}</b> {l.text}</li>) : '等待首出'}</ol>
    </Modal>}
    {!v.winner && dialog === 'exit' && <Modal title="离开牌桌？" close={close}>
      <p>{code ? '离开后将退出房间，无法恢复本局座位。' : '本局人机对战将结束，不计入战绩。'}</p>
      <div className="actions"><button className="secondary" onClick={close}>继续游戏</button>
        <button className="primary" onClick={leave}>返回大厅</button></div>
    </Modal>}
    {v.winner && <Result {...props}/>}
  </main>;
}
