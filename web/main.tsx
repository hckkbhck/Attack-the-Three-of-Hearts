import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Table } from '../engine/core/table';
import { createDeck } from '../engine/core/cards';
import { hong3 } from '../engine/hong3';
import { withCandidate } from '../ai/policy.mjs';
import v4 from '../ai/v4.json';
import v5 from '../ai/v5.json';
import { cleanPlayerName, normalizeRoomCode, type RoomSnapshot } from '../protocol';
import { useOnline, online } from './online';
import { PlayingCard } from './components/PlayingCard';
import { Icon, Modal, Rules } from './components/Shared';
import { Portrait } from './components/Portrait';
import { Board, readStats } from './Board';
import './components/components.css';
import './style.css';

const mode = new URLSearchParams(location.search).get('ai');
const experiment = mode === 'candidate' || mode === 'v4' || mode === 'v5';
const checkpoint = mode === 'v4' ? v4 : v5;
const botNames = ['我', '橘子', '团团', '小青', '豆包'];
const hero = ['S4', 'D3', 'H3', 'H5'].map(code =>
  createDeck().find(card => card.suit + card.rank === code)!);

function Brand() {
  return <div className="brand"><b>♥</b>捣红三</div>;
}

function Lobby({ start }: { start: (n: number) => void }) {
  const [n, setN] = useState(4);
  const [dialog, show] = useState<'rules' | 'friends' | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const stats = readStats();
  const close = () => { show(null); online.clearError(); };
  return <main className="lobby">
    <header><Brand/><button className="tool" onClick={() => show('rules')}><Icon name="book"/>规则</button></header>
    <div className="homeContent">
      <div className="hero">
        <div className="sunburst"/>
        <div className="fan" aria-hidden="true">
          {hero.map(c => <PlayingCard key={c.id} card={c} w="var(--hero-w)"/>)}
          <i className="glint"/><i className="glint"/><i className="glint"/>
        </div>
        <h1>捣<span>红</span>三</h1>
        <p className="motto">{experiment && n === 5 ? `五人人机 · 训练版 v${checkpoint.version}` : "红桃五先出 · 全队脱局结算"}</p>
      </div>
      <div className="choices">
        <div className="switch" role="group" aria-label="对局人数">{[3,4,5].map(i =>
          <button key={i} aria-pressed={n === i} onClick={() => setN(i)}>{i} 人</button>)}</div>
        <button className="primary" onClick={() => start(n)}><Icon name="play"/>开始人机局</button>
        <button className="secondary" onClick={() => show('friends')}><Icon name="group"/>好友组局</button>
        <div className="stats">本机战绩　<b>{stats.games}</b> 局　<b>{stats.wins}</b> 胜</div>
      </div>
    </div>
    {dialog === 'rules' && <Rules close={close}/>}
    {dialog === 'friends' && <Modal title="好友组局" close={close}>
      <div className="friends">
        <label>我的昵称<input placeholder="昵称" maxLength={12} value={name}
          onChange={e => setName(e.target.value)}/></label>
        <p>新开 {n} 人桌，空位在开局时由电脑补齐。</p>
        <button className="primary" onClick={() => online.enter(cleanPlayerName(name) || '房主',
          { t: 'create', gameId: 'hong3', seats: n })}>创建房间</button>
        <div className="split">或加入已有房间</div>
        <div className="join"><input placeholder="房间号" maxLength={4} value={code}
          aria-label="房间号" onChange={e => setCode(normalizeRoomCode(e.target.value))}/>
          <button className="secondary" disabled={code.length !== 4} onClick={() =>
            online.enter(cleanPlayerName(name) || '牌友', { t: 'join', code })}>加入房间</button></div>
      </div>
    </Modal>}
  </main>;
}

function Waiting({ room, seat, host }: { room: RoomSnapshot; seat: number | null; host: boolean }) {
  return <main className="waiting"><section className="sheet">
    <div className="roomHead">{room.seats.length} 人桌　房间号 <b data-testid="room-code">{room.code}</b></div>
    <p>{seat === null ? '正在观战，可选择空位入座。' : '把房间号发给好友，在同一服务器加入。'}</p>
    <div className="roomList">{room.seats.map((s, i) => <div className="roomSeat" key={i} data-testid="room-seat">
      {s.kind !== 'empty' ? <Portrait seat={i}/> : <span className="empty">{i + 1}</span>}
      <b>{s.name || '空位'}{seat === i && '（我）'}</b>
      {s.kind === 'human' && <span>{s.connected === false ? '离线' : room.hostId === s.playerId ? '房主' : '已入座'}</span>}
      {s.kind === 'empty' && <button onClick={() => online.send({ t: 'sit', seat: i })}>入座</button>}
      {host && s.kind !== 'human' && <button onClick={() => online.send({ t: 'bot', seat: i, add: s.kind === 'empty' })}>
        {s.kind === 'bot' ? '移除电脑' : '添加电脑'}</button>}
    </div>)}</div>
    <p>{host ? '开局时，电脑会自动补齐空位。' : '等待房主开始对局…'}</p>
    <div className="actions">
      <button className="secondary" onClick={() => online.leave()}>返回大厅</button>
      {host && <button className="primary" onClick={() => online.send({ t: 'start' })}>开始对局</button>}
    </div>
  </section></main>;
}

function Local({ count, leave }: { count: number; leave: () => void }) {
  const [matchNo, setMatchNo] = useState(1);
  const [table, setTable] = useState(() => makeTable());
  function makeTable(dealer?: number) {
    const game = count === 5 && experiment ? withCandidate(checkpoint.weights) : hong3;
    return new Table(game, botNames.slice(0, count).map((name, i) => ({ name, isBot: i !== 0 })),
      { dealer }, { humanTimeoutMs: 20_000, onError: console.error });
  }
  const [, redraw] = useState(0);
  useEffect(() => {
    const unsubscribe = table.subscribe(() => redraw(x => x + 1));
    table.start(); redraw(x => x + 1);
    return () => { unsubscribe(); table.dispose(); };
  }, [table]);
  return <Board key={matchNo} deadline={table.deadlines[table.state.turn]} view={table.view(0)} log={table.log} leave={leave}
    matchNo={matchNo} seats={table.seats} auto={!!table.seats[0].auto}
    setAuto={on => table.setAuto(0, on)} act={action => table.act(0, action)}
    again={() => {
      const dealer = (table.state.finish[0] + 1) % count;
      setMatchNo(matchNo + 1);
      setTable(makeTable(dealer));
    }}/>;
}

function App() {
  const [local, setLocal] = useState(0);
  const net = useOnline();
  const { room, you, game } = net;
  useEffect(() => {
    if (!net.error) return;
    const timer = setTimeout(() => online.clearError(), 3500);
    return () => clearTimeout(timer);
  }, [net.error]);
  let screen;
  if (local) screen = <Local count={local} leave={() => setLocal(0)}/>;
  else if (room && you && game) {
    const { matchNo, version, view, seat } = game;
    screen = <Board key={room.code + matchNo} view={view} matchNo={matchNo} log={net.log}
      code={room.code} seats={room.seats.map(s => ({ ...s, name: s.name || '牌友', isBot: s.kind === 'bot' }))}
      deadline={game.deadlines[view.turn] - net.clockOffset} reaction={net.reaction}
      auto={seat !== null && !!room.seats[seat].auto}
      setAuto={on => online.send({ t: 'auto', on })}
      leave={() => online.leave()} again={you.isHost ? () => online.send({ t: 'start' }) : undefined}
      act={action => online.send({ t: 'act', matchNo, version, action })}/>;
  } else if (room && you && room.status === 'waiting') {
    screen = <Waiting room={room} host={you.isHost} seat={you.seat}/>;
  } else if (net.status === 'idle') screen = <Lobby start={setLocal}/>;
  return <>
    {screen}
    {(net.status === 'connecting' || net.status === 'reconnecting') &&
      <Modal title={net.status === 'connecting' ? '正在连接牌桌…' : '连接中断，正在重连…'}>
        <button className="secondary" onClick={() => online.leave()}>返回大厅</button>
      </Modal>}
    {net.error && <div className="toast" role="alert">{net.error}</div>}
  </>;
}
online.restore();
createRoot(document.getElementById('root')!).render(<App/>);
