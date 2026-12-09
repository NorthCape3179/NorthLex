# NorthLex

NorthLex 是一款安卓离线英语背词工具。可以导入自己整理的词包，按自己的节奏学习和复习。应用内也提供六级词汇和常用词词包。

- [下载 Android APK](https://github.com/NorthCape3179/NorthLex/releases/latest)
- [观看软件介绍](https://github.com/NorthCape3179/NorthLex/releases/latest/download/NorthLex-Intro-General.mp4)
- [下载示例词包](examples/northlex-sample.json)

## 怎么用

1. 在「词包」里勾选想学的词包和单元。默认随机抽新词，也可以切换为顺序。换词包后，之前的到期复习照常出现。
2. 点「继续学习」开始看词卡。可以听读音，先写下自己的猜测，再揭晓词义。猜测会留下记录，词卡也能收藏和记笔记。有例句、音标或星级时会随卡显示。
3. 根据熟悉程度选择「忘了」「模糊」或「认识」。选「忘了」后，该词最早在两个当地日历日之后进入复习。背过或复习过词卡的日子会自动打卡。

安装需要 Android 8.0 或更新版本。朗读由设备的语音合成引擎提供。学习进度、笔记和词包保存在本机。

## 导入词包

在「词包 → 导入 JSON」中选择 UTF-8 文件。可以从 [示例词包](examples/northlex-sample.json) 开始。更新同一词包时保留 `packId`、词 ID 和义项 ID，并提高 `revision`，这样已有记录还能关联到对应词卡。词条的 `importance` 可填 1、2 或 3，义项的 `examples` 可以包含英文 `text` 和中文 `translation`。

## 在电脑上预览

在仓库根目录运行以下命令，然后打开 [浏览器预览](http://127.0.0.1:8765/?demo=1)。首次访问会选中示例词包。

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory app/src/main/assets
```

Windows 构建需要 JDK（`javac`、`jar`、`keytool`）和 Android SDK。将命令中的 SDK 路径替换成你电脑上的路径。

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 -BuildTools "C:/Android/Sdk/build-tools/35.0.0" -PlatformJar "C:/Android/Sdk/platforms/android-35/android.jar"
```

## 词库来源

「六级词汇」取自 [ECDICT](https://github.com/skywind3000/ECDICT) 的 CET-6 标记词条，按词频排列，保留上游 [MIT 许可及版权声明](https://github.com/skywind3000/ECDICT/blob/master/LICENSE)，完整许可文字也随词包分发。

「四六级常用词」沿用 [NGSL 1.2](https://www.newgeneralservicelist.com/new-general-service-list) 的频率排名，选出 ECDICT 中标有 CET-4 或 CET-6 的词，加上 ECDICT 释义。NGSL 作者为 Charles Browne、Brent Culligan 和 Joseph Phillips，基于 NGSL 改编的词表采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
