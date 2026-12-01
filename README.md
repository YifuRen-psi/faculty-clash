# Faculty Clash

用 Chrome、Edge 或 Firefox 打开 `index.html` 即可游玩。游戏使用键盘，资源都在项目内，无需安装依赖或启动服务器。页面默认是单人对战，右上角可切换至同一键盘的本地双人。

## 用 GitHub Pages 分享

1. 在 GitHub 创建公开仓库，例如 `faculty-clash`，把项目文件提交到 `main`。保持 `index.html`、`styles.css`、`combat.js`、`game.js`、`assets/` 与 `.nojekyll` 的相对路径。请确认隐藏文件 `.nojekyll` 也已上传。
2. 进入仓库的 **Settings → Pages**。在 **Source** 选择 **Deploy from a branch**，然后选择 **main** 与 **/(root)** 并保存。
3. 部署完成后，从 Pages 设置页复制发布地址。若仓库名为 `faculty-clash`，地址格式为 `https://你的用户名.github.io/faculty-clash/`。后续推送到 `main` 会更新网页。 [GitHub Pages 官方文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

访客可以用电脑浏览器直接打开链接，各自在自己的设备上游玩。双人模式使用同一台电脑的键盘。

## 操作

| 动作 | P1 · Mark Hersam | P2 · Chad Mirkin |
| --- | --- | --- |
| 移动 | A / D | ← / → |
| 跳跃 / 下蹲 | W / S | ↑ / ↓ |
| 轻击 / 重击 | J / K | N / M |
| 低段攻击 | S + K | ↓ + M |
| 飞行道具 | 面向对手输入 ↓ ↘ → + 轻击 | 同左，换边后镜像 |

面对右时，P1 的必杀输入是按住 S，再按住 D，松开 S 后按 J。面对左时，把 D 换成 A。按住向后可站防，后下可挡低段。跳攻需要站防，飞行道具相撞会相消。每局 60 秒，可按 R 重开。勾选「碰撞框」可查看绿色受击框、红色攻击框和橙色飞行道具判定框。

战斗以每秒 60 次逻辑更新处理招式的起手、有效时间、收招、命中停顿和硬直。机制参考《街头霸王 6》经典控制的方向指令，Demo 将普通攻击压缩为两个键。角色、招式数值、画面和实现均为本项目制作。[Capcom 官方手册](https://game.capcom.com/manual/SF6/en/ps5/page/2/3)

## 生成和更换角色动作

1. 在支持 ImageGen 的对话中附上角色概念图。把 [生成提示词](sprite-prompts.txt) 里的共用段落和对应角色段落合并使用。每个角色生成一张透明 PNG。
2. 检查六个全身动作是否完整。用 PowerShell 切出每帧并以脚底为基线打包。下面的默认裁切范围适用于这次生成的 1536 × 1024 动作表。新动作表若有偏移，可传入 `-LayoutFile`，内容是按行读取的六项 JSON 数组。每项提供 `x`、`y`、`w`、`h` 源图裁切矩形和 `anchor` 源图中角色身体的水平锚点。可用 `-Scale` 调整整张表的缩放比例。

   ```powershell
   .\scripts\import-sprites.ps1 -Source 'C:\path\to\generated-sheet.png' -Output '.\assets\hersam.png'
   ```

3. 两名角色的游戏图集分别是 `assets/hersam.png` 和 `assets/mirkin.png`。每张为 672 × 432，分为 3 列 2 行。每格 224 × 216，单格脚底锚点为 (112, 198)。依次是站姿、步态、下蹲、轻击、重击和受击。刷新后用移动、跳跃、攻击、防御和受击检查对齐。

这个版本用六个姿势配合逐帧状态切换、位移和变形制作短动画。例如跳跃复用步态图，起手和收招回到站姿，低段复用压低的重击姿势。`combat.js` 中的 `moves` 控制伤害、距离和帧数，`game.js` 负责选帧和绘制特效。换图后可打开碰撞框来校验出手位置。
