# 第五阶段 · 普通席拦截与让牌

[计划](../ai/guard/plan.md) · [完整分层和区间](GUARD_RESULTS.md)

冻结 D 为基准。加载时核验 C 和 D 的 SHA-256。独立裁判使用系统随机数作 Fisher–Yates 洗牌和随机首发，冻结完整牌序与发牌起点，分组内及组间查重。没有按真实阵营抽样。冒烟 40 副，第一批训练 12000 副、开发 3000 副，第二批另训 60000 副、开发 6000 副，封存 20000 副。每五副轮换一遍焦点席，其他席分别为全 C、全 D、全 V5、C/B/V5/原规则、D/C/B/V5，五组等量，混合位置每 25 副旋转。首批 40 副跑出 99 条冒烟轨迹，排除在训练外。

## 策略与边界

仅普通席可能改选，自己持红桃三或方块三时沿用 D。方块三仍在场且剩 1 至 6 张、本席余至多 8 张、有选择且不能直接出完时，比较过牌、大小单张或对子、打后只余一组等合法选项。61 维输入由 23 项公开与本席上下文和两份 19 项动作描述组成。包含方三前还剩几个在场席位、余牌张数、已知队友是否能匹配张数、单张上方尚未出现的牌数、出牌后剩下的组合、是否拆牌等。未向具体他家分配未知牌。红桃三公开前不标记对方双三。受限席位进程仅接收本席观察、合法动作、公开历史摘要及策略，无法读取牌序文件。完整回放仅供裁判复核。

焦点席走 D，每副最多三处各分叉一次，另一个动作执行后继续 D。每条训练记录只含上述输入与本席事后配对奖励差。目标为得分差、两倍胜局指示差、0.45 倍接手当轮脱局次数差及可调的接手次数差之和。双三已公开时样本权重为 3，其余为 1。block 与 deep 对单纯接手的权重为 0，team 为 0.25，balance 为 0.09。策略最高预测增益超过 0.15 才改选。第一代和第二代 block 均用 140 棵深度至多 7 的树，最多 40 叶。第二代其余版本用 300 棵深度至多 10 的树，最多 106 叶。学习率 0.055，L2 为 15，最少叶样本 40。参数计阈值、叶值、偏置，另须加载冻结的 C 和 D。

第一轮 29796 条完整轨迹，采集 29.86 秒，17796 个训练样本中 3556 个已公开双三。block、team 分别 9877、9961 参数，拟合 1.12、1.10 秒。开发一 9000 局用时 17.63 秒。相对 D，block 在面对双三的普通席均分升 0.06788，接手当轮脱局少 21 次。team 均分升 0.01131，接手当轮脱局多 18 次。由此增加中间权重 balance，保留同容量 block 对照。

## 复现

Node 24.24.0、scikit-learn 1.8.0、NumPy 2.3.5。在私有的新目录放置 C.json、wave2-wide.json 及备份中的六个 .private 文件。若生成全新牌组，则仅放入两份模型并运行下方注释命令。所有输出使用不同目录以保护历史文件。完整备份已含输出，可直接运行末尾报告命令。分片 0 至 3 的 .gz 为局号、策略及动作序列，按局号对应 .private 的从零开始行号。每个动作含席位、轮次和牌 ID，空数组表示过牌。branch 与 explore 第一处不同为干预点。训练 .samples 和评估 .rows 分开存储。

```sh
d=../guard-new
# node --import tsx --input-type=module -e "import {freeze} from './ai/value/deal.mjs';import {guardSizes} from './ai/guard/protocol.mjs';await freeze('../guard-new',false,guardSizes)"
npm run check
node ai/value/launch.mjs "$d" guardSmoke smoke explore
node ai/value/launch.mjs "$d" guard1 guard1 explore
python3 ai/league/fit.py "$d" guard1
node --import tsx ai/value/verify.mjs "$d"/guard1-{block,team}
node ai/value/launch.mjs "$d" guardDev guardDev D guard1-block:0.15 guard1-team:0.15
node ai/value/launch.mjs "$d" guard2 guard2 explore
python3 ai/league/fit.py "$d" guard2
node --import tsx ai/value/verify.mjs "$d"/guard2-{block,deep,balance,team}
node ai/value/launch.mjs "$d" guardTune guardTune D guard2-block:0.15 guard2-deep:0.15 guard2-team:0.15 guard2-balance:0.15
node ai/value/launch.mjs "$d" guardTest guardTest D guard2-deep:0.15 guard2-team:0.15
node --max-old-space-size=2048 --import tsx ai/value/check.mjs "$d" smoke guard1 guardDev guard2 guardTune guardTest
python3 ai/value/report.py "$d" guardDev guardTune guardTest
for t in guardDev guardTune guardTest; do python3 ai/league/intervals.py "$d" "$t"; done
python3 ai/guard/cooperation.py "$d" guardDev guardTune guardTest
```

## 第二轮与锁定

新增 148867 条训练轨迹，采集 135.28 秒。累计 72000 副，178663 条含共用前缀的完整轨迹，15296323 步，106663 个配对样本，其中 21302 个已公开双三。按实际局数汇总时，不将反复拟合算作额外对局。开发二共 30000 局，用时 55.60 秒。表内差值均相对 D，专项仅计面对双三的普通席 883 副。

|版本|新增数值参数|拟合秒|总均分差|专项均分差|专项接手当轮脱局次数差|平均微秒|
|---|---|---|---|---|---|---|
|block|11019|4.50|+0.03200|+0.07135|−38|132.15|
|deep|61461|11.93|+0.04283|+0.07474|−46|223.43|
|balance|61431|11.17|+0.03083|+0.03737|−19|242.56|
|team|60623|10.14|+0.03117|+0.04643|+44|237.36|

选择 team 为 E。它在两轮开发中均改善专项得分和接力。deep 作为次要比较，便于量化降低让牌奖励的代价。两者在打开封存集之前均已固定。每版比对 200 个 Python 与 JavaScript 推理结果，容差 1e−10。项目 44 项测试通过，类型检查和构建通过。命令行入口完成实际对战，网页默认策略未改，未接入 GPT。

## 独立复证结论

20000 副、60000 局，5073289 步，98.94 秒。各池各席均为 800 副。公开动作回放核对、分支检查和逐局配对检查通过。E 胜 6047、平 7207、负 6746，胜率 30.235%，均分 0.08855。D 胜率 29.565%，均分 0.06245。E 的胜率提高 0.670 个百分点（配对 95% 区间 0.442 至 0.898），均分提高 0.02610（0.01896 至 0.03324）。339913 次决策中改选 7305 次，非法和漏收均为 0。E 平均用时 222.94 微秒，P99 为 2.797 毫秒，D 分别为 107.51 微秒和 0.988 毫秒。

面对双三的普通席共 2929 副。E 胜 504、平 1226、负 1199，均分 −0.64664。相对 D 胜率提升 1.024 个百分点（0.292 至 1.757），均分增加 0.0444（0.0254 至 0.0634）。可让未让次数从 89 增至 862，同时让牌后队友接手率从 51.82% 提高到 57.87%，当轮接手脱局从 1005 次增至 1118 次。机会数受打法影响，不能将每次拦截视作因果改善。2 对 3 普通席 9709 副，均分增加 0.0404。三个红方分组均按 D 原样执行。

E 达到预设目标，推荐用于离线试打，保留 D 回退。deep 均分达到 0.10055，但全局接手当轮脱局比 D 少 218 次，专项少 145 次。下一步可在方三压迫最紧且己方可连续出完时加强拦截，另留新牌检验能否保留 E 的接力效果。当前仅替换焦点席，无法推断四名普通席同时采用 E 的效果。含原规则的混合组胜率差区间跨零。
