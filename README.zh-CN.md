# 贡献守夜（Contrib Vigil）

**你的 GitHub 贡献图，就是今晚的关卡。**

输入任意 GitHub 用户名，这个人最近 53 周的贡献图会变成一局 5 分钟的生存游戏：你是黑夜里的一只萤火虫，一年里的每一周是夜里的大约 6 秒，提交多的那一周影子更多，全年提交最多的那一天，首领“夜魇”登场。守住这点光，撑到天亮。

<a href="https://juejiutian-crypto.github.io/contrib-vigil/?lang=zh">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/sample-zh-dark.svg">
    <img alt="机器人打完一年的贡献" src="docs/sample-zh.svg">
  </picture>
</a>

上面这张卡片就是这个项目放进个人主页 README 的东西：机器人把你这一年打一遍，它撑过的那些周会亮起来，卡片上写着它的光熄灭在第几周，然后问来访的人能不能打得更好。

[English](README.md)

## 三种用法

**1. 玩。** 打开 <https://juejiutian-crypto.github.io/contrib-vigil/?lang=zh>，输入用户名，点“开始守夜”。地址后面带 `?user=名字` 会直接打开那个人的关卡，所以一个关卡可以当挑战发给别人。同一张贡献图永远生成同一关，两个人打开 `?user=名字` 面对的是同一个夜晚。

**2. 看。** 点“看机器人守夜”，内置的机器人会自己打。随时动一下操作就能接管。

**3. 挂到个人主页。** 一个 GitHub Action 每天让机器人把你这一年打一遍，生成一张会动的 SVG 卡片，点卡片就进你的关卡。

## 一年怎么变成一关

| 贡献图里 | 游戏里 |
| --- | --- |
| 一周 | 夜里的约 5.7 秒，整局 5 分钟 |
| 一周的提交数 | 这一周影子出现的速度，按你自己最猛的一周来比。没提交的一周就是喘息 |
| 最猛的几周（最多 6 个） | 一次合围，横幅上会写是哪一周 |
| 提交最多的那一天 | 首领“夜魇”登场的时刻 |
| 最长连续提交天数 | 首领更硬 |
| 全年总提交 | 整体难度的小幅加成，取对数，所以提交特别多的人也能得到能玩的关卡 |

规则全在 [`src/level/LevelGen.js`](src/level/LevelGen.js) 一个文件里，数值集中在开头的 `TUNING`。

## 操作

| | 键鼠 | 触屏 |
| --- | --- | --- |
| 移动 | WASD 或方向键 | 在左半屏按住拖动 |
| 射击 | 鼠标瞄准，按住左键 | 在右半屏按住拖动 |
| 冲刺 | 空格 | 右下角按钮 |
| 选强化 | 提醒条出现时按 1 / 2 / 3 | 点卡片 |
| 其他 | Esc 暂停，M 静音 | |

## 把卡片挂到个人主页 README

1. 在你的个人主页仓库（和你的用户名同名的那个仓库）里新建 `.github/workflows/contrib-vigil.yml`，内容照抄 [`examples/contrib-vigil.yml`](examples/contrib-vigil.yml)。它每天跑一次，把卡片推到名叫 `output` 的分支。想要中文卡片，在 `with:` 下面加一行 `lang: zh`。
2. 把下面这段加进个人主页的 `README.md`，把 `YOUR_NAME` 换成你的用户名（共三处）：

```html
<a href="https://juejiutian-crypto.github.io/contrib-vigil/?user=YOUR_NAME">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YOUR_NAME/YOUR_NAME/output/contrib-vigil-dark.svg">
    <img alt="Contrib Vigil" src="https://raw.githubusercontent.com/YOUR_NAME/YOUR_NAME/output/contrib-vigil.svg">
  </picture>
</a>
```

Action 的参数：

| 参数 | 默认值 | 含义 |
| --- | --- | --- |
| `github_user_name` | 仓库的所有者 | 用谁的贡献图 |
| `github_token` | 工作流自带的令牌 | 只用来读公开的贡献日历 |
| `output_dir` | `dist` | 文件写到哪个文件夹 |
| `lang` | `en` | 卡片上的文字：`en` 或 `zh` |

Action 会写出三个文件：`contrib-vigil.svg`（浅色）、`contrib-vigil-dark.svg`（深色）和 `contrib-vigil.json`（日历数据，可玩页会读它，所以你的关卡和你的卡片总是对得上）。

## 自己运行

游戏没有构建步骤。下载仓库后直接打开 `index.html`，或者用任意静态文件服务器打开这个文件夹。

卡片生成器是一个普通的 Node 脚本，没有任何 npm 依赖（Node 18 及以上）：

```bash
# 从 GitHub 接口取数据（令牌放在 GITHUB_TOKEN 里，只读公开数据）
GITHUB_TOKEN=... node bin/contrib-vigil.js --user YOUR_NAME --out dist --lang zh

# 不联网：按名字生成一份示例日历
node bin/contrib-vigil.js --user YOUR_NAME --demo --out dist --lang zh

# 用存下来的日历文件
node bin/contrib-vigil.js --user YOUR_NAME --calendar calendar.json --out dist --lang zh
```

## 数据从哪来

- **Action 和命令行**用工作流的令牌向 GitHub 官方 GraphQL 接口要贡献日历，只读每天的公开贡献数。
- **可玩页**上不能放令牌，所以对你输入的用户名按顺序试两个公开来源：先找这个用户用 Action 发布在自己个人主页仓库里的 `contrib-vigil.json`，再找公开的 [github-contributions-api](https://github.com/grubersjoe/github-contributions-api)。两个都没回应时，按名字生成一个示例关卡，并在界面上说明是示例。
- 除此之外不向任何地方发送数据。最好成绩、语言选择和上次填的用户名只存在你浏览器的本地存储里。

## 代码结构

不用框架，也不用打包工具：`index.html` 按顺序加载普通脚本，共用一个命名空间。

```
src/core/    事件总线、状态机、对象池、空间哈希、可设种子的随机数、多语言
src/data/    配置、敌人、武器、基础波次表、全部界面文案（中英）
src/sim/     游戏模拟。不碰 DOM，不碰引擎，在浏览器和 Node 里跑出来一样
src/level/   Calendar.js（整理各种格式的日历、做统计）和 LevelGen.js（日历 → 关卡）
src/bot/     机器人玩家，以及无头跑完整局并按周出战报的运行器
src/render/  SvgCard.js：日历 + 关卡 + 战报 → 会动的 SVG（纯字符串拼接）
src/net/     浏览器端的日历来源
src/view/    Phaser 3 渲染、特效、声音
src/ui/      DOM 界面、抬头显示、输入。界面只发“意图”事件，由 app/main.js 翻译成动作
bin/         Action 调用的命令行入口
```

模拟是确定性的，而且不依赖引擎，所以 Action 里的机器人打的就是真正的游戏，不是另写的一套动画：卡片上画的是你的关卡里真实发生的事。

## 测试

```bash
npm test          # 单元测试 + 在一个很小的假 DOM 里走一遍页面流程，不用装任何依赖
npm run soak      # 机器人在示例日历上打 30 整局：看平衡和性能
```

## 现状

0.1 版。关卡生成、机器人、卡片生成和页面流程都有上面的测试覆盖。还没有对着线上服务实际跑过的部分：命令行里的 GitHub GraphQL 请求、Action 在 GitHub 上的运行、可玩页的两个数据来源。

## 致谢与许可

[MIT](LICENSE)。底层的游戏是同一作者的原创生存游戏《萤火守夜》。渲染用的是 [Phaser 3](https://phaser.io)（MIT），放在 `vendor/` 里。
