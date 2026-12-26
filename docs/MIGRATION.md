# 捣红三 · DeskPark 迁移记录

## 来源和许可

候选工程从本仓库初始提交 `50b438f` 独立开发，按文件引入 [solitern/DeskPark 的固定版本](https://github.com/solitern/DeskPark/tree/f194993c8cc8d33b587d3807f6d2faed1543a53e)。核对时上游 `main` 指向 `f194993c8cc8d33b587d3807f6d2faed1543a53e`，根目录 `package.json` 标注版本 `0.3.0`。后续比较代码以提交号为准。

本仓库保留原 [MIT 许可](../LICENSE)。[DeskPark 许可全文](../third-party/DeskPark.LICENSE) 保留上游的 `Copyright (c) 2026 solitern` 和 MIT 授权、免责声明。构建时将两份许可一并放入 `dist/`，页面服务提供 `/LICENSE` 与 `/DeskPark.LICENSE`。分发源码或构建产物时请保留两份文件。

## 复用与裁剪

表中左列均为上游仓库路径。单机由浏览器运行牌桌，联机由服务端运行牌桌。两者使用同一份 `hong3` 定义。

| 上游文件 | 候选文件 | 保留与修改 |
| --- | --- | --- |
| `packages/engine/src/core/cards.ts` | [engine/core/cards.ts](../engine/core/cards.ts) | 保留自然点数、花色、实体牌 ID、建牌、排序、取牌和移除校验。只调整注释，捣红三的牌力另行计算。 |
| `packages/engine/src/core/rng.ts`、`timers.ts` | [rng.ts](../engine/core/rng.ts)、[timers.ts](../engine/core/timers.ts) | 沿用可设种子的随机数、Fisher–Yates 洗牌与定时器封装，便于复现发牌及调度电脑出牌。 |
| `packages/engine/src/core/types.ts` | [types.ts](../engine/core/types.ts) | 保留 `GameDefinition`、座位、初始化、公开日志接口。类别收窄到扑克，去掉大模型提示与候选动作接口。 |
| `packages/engine/src/core/table.ts` | [table.ts](../engine/core/table.ts) | 保留 `Table` 的轮次校验、状态版本、订阅、分座视图、日志、限时和掉线托管。去掉外部模型异步决策及取消逻辑。 |
| `packages/protocol/src/index.ts` | [protocol.ts](../protocol.ts) | 保留房号、昵称清理、会话握手、房间与牌局快照。创建房间限定 `hong3`，出牌携带局号和版本。去掉自由聊天、头像目录和多玩法设置。 |
| `apps/server/src/rooms.ts` | [server/rooms.ts](../server/rooms.ts) | 保留房主、座位、观战、补电脑、会话恢复、逐座发送与空房清理。增加旧连接和过期动作检查、原班玩家续局发牌、换人清除旧局、脱局后限发预设表情。 |
| `apps/server/src/server.ts`、`net.ts` | [server/server.ts](../server/server.ts) | 把 WebSocket 挂接到网页同一端口的 `/ws`，保留连接限额、消息限流、心跳与清理。按直接连接地址计数，检查浏览器 Origin，去掉反向代理头解析与模型代理。 |
| `apps/web/src/lib/online.ts` | [web/online.ts](../web/online.ts) | 沿用状态订阅、重连退避、时钟校准、日志补发与去重。使用同源地址及当前标签页的 `sessionStorage` 恢复会话，离线期间不排队补发出牌。 |
| `apps/web/src/components/Suit.tsx`、`PlayingCard.tsx` | [Suit.tsx](../web/components/Suit.tsx)、[PlayingCard.tsx](../web/components/PlayingCard.tsx) | 沿用 SVG 花色、人头牌和王牌图形。调整类型导入，牌背改为红心，移除万能牌标志等专用状态。 |
| `apps/web/src/components/Hand.tsx`、`components.css` | [Hand.tsx](../web/components/Hand.tsx)、[components.css](../web/components/components.css) | 保留手牌选中、滑选、出牌展示及对应样式。重写尺寸测量和排布，窄屏长手牌分两行，支持键盘选牌。去掉按点数纵叠、还贡单选与音效调用。 |

## 新实现与未引入范围

- [engine/hong3/cards.ts](../engine/hong3/cards.ts) 定义点序、牌型、比较与组合枚举。[engine/hong3.ts](../engine/hong3.ts) 实现发牌、阵营、出牌轮转、胜负、试算、可见信息、人机策略与提示。房间只向每人发送其自己的手牌和公开桌面，观战者没有手牌。
- [web/index.html](../web/index.html) 与 [web/main.tsx](../web/main.tsx) 是捣红三的网页入口。手牌、牌列和单张牌分别由 `Hand`、`CardRow` 和 `PlayingCard` 渲染。[Board.tsx](../web/Board.tsx) 负责牌桌、提示和结算。[Portrait.tsx](../web/components/Portrait.tsx) 提供五个原创动物头像。[style.css](../web/style.css) 管理主题和响应式布局。后续可调整组件和 `--cw`、`--card-face` 等样式变量，保留实体牌 ID 与选牌接口。
- [build.mjs](../build.mjs) 用 esbuild 打包网页并复制入口和许可。[server/main.ts](../server/main.ts) 默认监听 `127.0.0.1:4173`，按指定路径提供静态文件并接入房间服务。房间和对局保存在服务进程内存里，进程重启后无法恢复原桌。
- 未引入上游 `games/` 下的斗地主、掼蛋等玩法、玩法注册表、麻将与棋类分析器，也没有沿用旧项目中的叫地主、底牌、倍数或积分逻辑。
- 未引入多游戏大厅、角色画廊、服务器设置页、旧牌桌页面、音频及角色素材、外部 AI 服务、训练工具、原生 Android 外壳与部署脚本。直接运行依赖为 React、React DOM 和 ws，构建及测试工具见 [package.json](../package.json)。

## 规则取舍

项目原始材料以《捣红三》`RULES.md` V1.0 为准。`DEV_NOTES.md` 和 `VERIFICATION.md` 用于核对边界。旧 PRD 与架构中的其他玩法描述不参与判牌。

| 问题 | 本版处理 |
| --- | --- |
| 发牌起点和首出 | 新桌随机确定发牌起点。同一批人续局从上一局首位脱局者开始发牌。无论发牌从何处开始，首手都须包含 ♥5。 |
| 身份公示 | 三人局按验证项 V4.3 将 ♦3 视为普通三，无公示。四、五人局由系统开局自动公示，省去手动确认。双三同人独自为一方。♥3 以任意牌型打出才亮明，结算另列双方阵营。 |
| 平点和炸弹 | 按规则第 2 节，同点对子不按花色解平，任何对三小于对四。三张炸、四张炸、双王依次增大，同级沿用 5 到 A、2、3、4 的点序。花色仅影响同值牌的展示排序。 |
| 脱局和继承 | 末手出完后，若尚未判胜，其他在局者仍须跟牌或跳过。全过后才由该玩家之后首位仍在局者开新轮。先前跳过者可在有人加牌后重新参与。 |
| 人机与提示 | 枚举合法出牌，优先一次走完、保留整组和小牌先出。电脑仅依据自己的牌和公示内容辨认队友，已知队友领牌时倾向让牌。 |

### 积分仅作试算

规则第 9 节只给出原则。**正式结果为胜负与实际脱局顺序，试算公式待确认。** `estimateScores` 只在一方全员脱局后提供结果，不影响判胜，不跨局累计。

1. ♥3 持有者权重为 3，四、五人局 ♦3 持有者为 2，其他人为 1。双三同人只取 3。
2. 每名胜方玩家与每名负方玩家各结算一次。胜方先于对方脱局时，系数为 3，否则为 2。仅在比较先后时把未脱局者排在已脱局者之后。
3. 单笔分值为 `胜方权重 × 负方权重 × 系数`。胜者加分，负者等量减分，全桌合计为零。

例如四人局依次由 ♥3、普通玩家甲、♦3 脱局，普通玩家乙仍有牌。此时红桃三阵营胜。按上述顺序，四人的试算分别为 +18、−13、+10、−15。

## 验证位置

下表列出各脚本检查的内容。执行方法和实际浏览器验收结果见 [README](../README.md)。

| 脚本 | 场景 |
| --- | --- |
| [tests/core.test.ts](../tests/core.test.ts) | 54 张牌及 ID 唯一性，大小王，同种子洗牌，重复和缺失 ID，手牌不被原地改动。 |
| [tests/hong3.test.ts](../tests/hong3.test.ts) | 依据 V1 至 V9 构造规则边界和残局。覆盖特殊三、双三同人、首出、越位、跟牌、炸弹接管、连续脱局、手牌隔离、队友让牌与试算。3、4、5 人各跑 120 个种子，共 360 局，逐步核对牌数、亮明、胜负和续局发牌。 |
| [tests/online.test.ts](../tests/online.test.ts) | 本机真实 WebSocket 多连接建房、入座、开局、逐步同步、结算及续局。另查观战权限、表情、断线托管、重连补日志、旧动作、房主交接、跨域拒绝和空房回收。 |
| [tests/browser.mjs](../tests/browser.mjs) | 从网页入口操作人机局，检查横竖屏手牌可触及性、选牌、提示、跳过、托管、结算与重开。五人桌检查多种窗口尺寸。两个浏览器上下文进入同一四人房，检查手牌隔离与刷新恢复，各自操作并托管至结算，核对阵营、名次、试算分及续局。 |
