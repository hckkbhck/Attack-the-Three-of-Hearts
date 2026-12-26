# 五人对战实验

仅适用于 [五人正式规则](FIVE.md)。原版保留，默认运行规则策略。安装 Node 22.14+ 和 npm，执行 npm ci、npm run check、npm start。打开 http://127.0.0.1:4173/?ai=candidate 后选择 5 人，确认训练版 v5 字样（?ai=v4 可切换前版，?ai=v5 固定本版），开始人机局。此入口所有电脑和托管使用候选，联机及三四人不变。实验指标衡量一席对四席原规则，不能直接代表四台候选对真人的表现。

## 复现

从仓库根目录执行下列命令，输出路径选新目录。每局视为独立房间首局，模拟无计时器。主程序不依赖 GPU、模型服务或私有文件。要验收网页，另开终端，设置 CHROME_PATH 为本机 Chrome 路径，再执行 npm run test:browser 和 node --import tsx tests/candidate.mjs。后者固定随机源并加速电脑延时，验证真实网页平局五个零分、无胜者、再来一局。

```sh
node --import tsx ai/data.mjs ../five-data generate 10000
node --import tsx ai/train.mjs ../five-data
node --import tsx ai/data.mjs ../five-data replay 1
node --import tsx ai/search.mjs ../five-v2 2
node --import tsx ai/search.mjs ../five-v3 3 ai/v2.json
node --import tsx ai/search.mjs ../five-v4 4 ai/v3.json
node --import tsx ai/search.mjs ../five-v5 5 ai/v4.json
node --import tsx ai/replay.mjs ../five-v5 320000
node --import tsx ai/audit.mjs ../five-data ../five-v2 ../five-v3 ../five-v4 ../five-v5
node --import tsx ai/eval.mjs ../five-data 8000000 3000 ai/v1.json coop rush safe attack
node --import tsx ai/eval.mjs ../five-v2 8100000 3000 ai/v1.json ai/v2.json
node --import tsx ai/eval.mjs ../five-v3 8200000 5000 ai/v2.json ai/v3.json
node --import tsx ai/eval.mjs ../five-v4 8300000 10000 ai/v3.json ai/v4.json
node --import tsx ai/eval.mjs ../five-v4 9000000 20000 ai/v3.json ai/v4.json
node --import tsx ai/eval.mjs ../five-v5 9100000 20000 ai/v4.json ai/v5.json
node --import tsx ai/cooperation.mjs 9100000 5000 ai/v4.json ai/v5.json
node ai/report.mjs ../five-data/eval-8000000.json ../five-v2/eval-8100000.json ../five-v3/eval-8200000.json ../five-v4/eval-8300000.json ../five-v4/eval-9000000.json ../five-v5/eval-9100000.json
```

训练输出 model.json 对应仓库 ai/vN.json。评估明细见 [分层报告](RESULTS.md)。每个评估种子各版本轮换同一被测座位，其他四席原规则，测试区间与训练互斥。分层 red 含双三，other 含面对双三的普通席，heart、diamond 仅指二对三的两个红席，solo 指双三，ordinary、vsSolo 分别指两种桌型的普通席。局数、让牌和收尾为代理指标，不能证明主动送牌等深层合作。

## 数据与学习

* V1 以 100000 至 109999 发牌。每席独立抽取策略，池中原规则三份、合作两份、保炸、激进、抢先脱局、随机各一份。共 918789 步，红胜 3866，普通胜 2278，平 3856，双三 1902。按完整局连续切分 8000、1000、1000。训练集 362894 个多动作决策，11 参数线性 softmax 一轮随机梯度下降，学习率 0.08 / sqrt(1 + 步数 / 30000)。训练 5.50 秒，验证和测试动作命中率 74.62% 与 74.49%。目标是拟合混合动作，包含劣质示范。首测错失 13 次收尾，均分落后，保留作对照。
* V2 起放弃混合示范目标，独立优化参数。可一次出完则收尾，已确认且仍在局的队友控牌时其余情况让牌。其余动作以牌力、拆组和炸弹成本为基础，叠加可见上下文与动作特征的交叉项。每次出牌只对合法动作评分。策略优化使用交叉熵方法，每轮围绕中心生成 10 对相反扰动，按个人积分加两倍胜局指示排序，取前 5 的权重均值与旧中心按 3 比 1 混合。个人奖励仅用于参数选择。无对手手牌、隐藏身份、局号、随机种子或终局数据进入特征。
* V2 40 参数，10 轮 × 20 × 250 局，种子 200000 起，2500 副牌，35.52 秒。V3 80 参数，增加公开身份、残局和余牌情境，每四局一局加入上一版，10 轮 × 20 × 500，400000 起，5000 副牌，67.15 秒。每轮各候选使用相同牌局以降低比较噪声。
* V4 128 参数，增加下家关系、单张威胁、双三公开状态和残局交叉项。15 轮 × 20 × 1000，1000000 起。每对镜像扰动独享 1000 副牌，以双方相对得分排名，合计 15 万副牌、30 万局，190.72 秒。四分之一对局加入 V3，另四分之一加入当轮中心。参数扰动随机源为 7100 加版本号，详细日程见 search.mjs。各版 search.json 保存轮次、候选、奖励、中心与累计用时。
* V5 冻结 V4 的 128 个参数，仅当本人没有红三时启用新增 80 个系数。V4 在 9000000 开始的配对组面对双三时仅赢 282/2964，原规则赢 311/2964。V5 只按可见的 ♦3 座位和余牌、下家压力、已公开的双三及可能队友的位置调整。♥3 未亮前不读取其归属。奖励改为个人积分加五倍胜局指示。16 轮 × 20 × 1000，种子 1300000 起，16 万副牌，32 万局，199.23 秒。9000000 组此前用于诊断，验证 V5 另取 9100000 组。
* 离线工具 audit.mjs 扫描全部裁判日志，独立复算发牌张数、出牌归属、首手、行动顺序、轮次、脱局、平局和零和积分，查跨批种子重叠。牌型和压制关系由引擎校验与规则测试覆盖。按局号精确回放另用 data.mjs replay 或 replay.mjs。
* 私有 judge.jsonl.gz 每行一局，局号从 1 起。V1 sample.json 为完整第 1 局，首手座位 0 打 ID 16、42，座位 1 过，最终红胜，积分 [2,4,-2,-2,-2]。训练、验证、测试 gzip 文件每行仅含本局各步的座位观察和动作索引。V2 起直接在线优化，裁判压缩步为 [座位,轮次,动作索引,牌 ID 列表]，空列表为过，r 和 p 对应搜索轮与候选索引。按局号顺序扫描回放核对初手、动作和结果。裁判日志仅供复盘，禁止送入策略或特征训练。结果文件 rows 保存配对评估，计时会随设备改变。
* 隔离验证交换暗藏 ♥3 的对手和另一对手的牌，同时保持公开信息不变，观察及决策必须一致。当前模型只用最新牌权、手牌及桌面摘要，尚未逐张记牌。每个动作按 ID 选择，裁判重新校验。策略之间没有跨席记忆。

## GPT 教师预案，尚未执行

只允许总共 50 局，使用 GPT 额度，不调用付费 API。先按规则制定策略，考虑保留成组牌、抢首脱、识别队友、阻止对方收尾和争平。前 25 局五席各用全新隔离上下文，后 25 局一席 GPT 对四席锁定的训练版，每个座位轮到五次。严禁共用会话或传递裁判日志。运行前须验证真实 GPT 调用环境能做到席位隔离、额度控制、禁用外部工具和持久记忆。

ai/teacher.mjs 的 requestAction 由裁判本地调用，仅将白名单观察和公开动作历史序列化给独立回调。只接受零起合法整数 ID，非法、超时和故障回退原规则，过期回复丢弃。裁判须绑定房间、局次、版本和座位，在应用时原子核对并重新验证动作，独立记录耗时、原始 ID、回退原因和模型版本，禁止将审计记录发给其他席。当前只测试本地契约与失败路径，未接真实 GPT、未产生教师样本。
