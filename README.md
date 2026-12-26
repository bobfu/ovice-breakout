<div align="center">
  <img src="docs/round.gif" alt="咖啡杯和三把冒着热气的水壶" width="174">
  <h1>ovice breakout</h1>
  <p>你负责招呼大家，水壶负责分组。</p>
  <p>A little kettle for hosting timed breakout groups in ovice.</p>
  <p><a href="https://chromewebstore.google.com/detail/ovice-breakout/baicjjfjifdbealcigabfjbjbdikacbd">Chrome 商店</a> · <a href="https://github.com/bobfu/ovice-breakout/releases/latest/download/ovice-breakout.zip">下载最新版 ZIP</a> · <a href="https://bobfu.github.io/ovice-breakout/">在线试用</a> · <a href="https://bobfu.github.io/ovice-breakout/guide.html">使用指南</a> · <a href="https://github.com/bobfu/ovice-breakout/issues">反馈问题</a></p>
</div>

![分组结果预览，使用虚构的示例名单](docs/images/01-groups.png)

## 主持一场线上活动

1. **把水壶拖到顺手的地方。** 进入 ovice 空间后点小绿壶，设定每组人数和每轮时长。默认 3 人、15 分钟。
2. **点「开始分组」。** 水壶读取在线显示名，在本机随机分组。同名会合并，人数不能整除时，最后一组可能更小。点「换一换」可用同一批人重排。
3. **决定通知谁。** 只想发给部分人，点「复制结果」。想通知整个空间，先填入 DM，核对后再发。可以在原输入框改名单，保留 @all 和组号后手动发送。
4. **放心聊。** 水壶会冒热气，最后一分钟加快，到点安静地跳。人在小房间也可以提前准备下一轮。「最后一轮」会提示大家何时可以自由串组或离开。

> [!IMPORTANT]
> 右上角的闪电会直接发送并 @ 全员，不再确认。仅在有权通知全场时使用。想先试试，可以用网页上的九位虚构朋友。

## 版本与安装

**日常使用推荐[从 Chrome 商店安装](https://chromewebstore.google.com/detail/ovice-breakout/baicjjfjifdbealcigabfjbjbdikacbd)**，由 Chrome 自动检查更新。新版若需要额外的网站访问权限，请按浏览器提示确认。

**想先体验 GitHub 版？** [下载最新版 ZIP](https://github.com/bobfu/ovice-breakout/releases/latest/download/ovice-breakout.zip) · [查看更新记录](https://github.com/bobfu/ovice-breakout/releases)

1. 解压下载的 `ovice-breakout.zip`，将文件夹放在准备长期保留的位置。
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的文件夹。
3. 进入 ovice 空间，点小绿壶即可。若已安装商店版，请只启用一个版本，避免出现两把水壶。

GitHub 版需要手动更新。下载新包，解压替换原目录中的扩展文件，再到扩展管理页点击「重新加载」。若你下载的是 GitHub 自动生成的 Source code 压缩包，请选择其中的 `release/` 目录。

## 开发

使用原生 JavaScript 和 Manifest V3，无需安装 npm 依赖。建议使用 Node.js 20+ 和 Python 3.9+。

```sh
python3 package.py
node --test tests/*.test.cjs
```

打包脚本会从 `popup.html` 和 `popup.css` 生成浮窗使用的 `layout.js`，检查清单和资源，再写入 `dist/`。修改界面后先运行脚本，重新加载扩展即可。

- `release/content.js` 读取在线列表，`release/chat.js` 处理 DM 草稿及发送检查。
- `release/popup.js` 处理分组与计时，`release/kettle.js` 和 `release/float.js` 负责水壶和浮窗。
- `tests/` 使用虚构数据，不连接真实空间。请勿在有无关成员的空间测试全员发送。

## 隐私与反馈

仅在支持的 ovice 网站启用。扩展本机记住水壶位置、人数和时长。名单与结果不写入扩展存储，不发给开发者。复制或填入草稿会写入系统剪贴板，聊天草稿和消息由 ovice 处理。详见[隐私政策](https://bobfu.github.io/ovice-breakout/privacy.html)。

[反馈问题](https://github.com/bobfu/ovice-breakout/issues/new)时请附浏览器版本、扩展版本和复现步骤。请隐去姓名、空间地址、聊天记录和密码。

## 致谢与许可

由 Bob Fu 独立开发，与 ovice 官方无隶属关系。感谢[乔尔事务所](https://quaily.com/yzhu1015)绘制水壶插画。

代码采用 [MIT](LICENSE) 许可证。插画、动画、图标及截图中的相关美术素材另见 [NOTICE](NOTICE.md)。
