# 遗落梦境 · 排版样张

这是一份用于 **阅读排版实测** 的长文样张。它覆盖 Arolia 阅读视图需要稳定消化的常见结构。请用它观察行长、行距、段落节奏、标题层级与代码块表现。
  
## 一、正文节奏

真正的阅读体验，不是把字排进窗口，而是让眼睛愿意往下走。行长过长，视线回行会累；过短，节奏会碎。中文阅读的合适栏宽，通常落在每行 28–40 个汉字之间。

段落之间需要呼吸。间距太紧，文章像一堵墙；太松，结构就散了。Arolia 把段落间距、行高和栏宽收进阅读令牌，目标是先舒服，再谈漂亮。

> 引用是一种语气。它把作者的停顿排进版面，让读者在密度变化里换一口气。
>
> 多段引用同样成立。哪怕第二段只是补充，也值得被同样对待。

### 三级标题之后的继续

#### 四级标题 `#### 与正文接近`，用来标记小节即可，不必抢戏。

##### 五级标题

###### 六级标题

## 二、列表

- 无序列表的第一项
- 第二项里可以有 **粗体**、*斜体*、`行内代码`
  - 嵌套一层
  - 另一条
- 第三项

1. 有序从一开始
2. 顺着往下
3. 也可以嵌套：
   1. 小一
   2. 小二

## 三、代码与表格

```dart
class ReadingMetrics {
  const ReadingMetrics({
    required this.bodySize,
    required this.bodyHeight,
    required this.measure,
  });

  final double bodySize;
  final double bodyHeight;
  final double measure;
}
```

| 主题 | 底色气质 | 适合    |
| -- | ---- | ----- |
| 日  | 中性亮  | 白天强光  |
| 夜  | 低亮暗  | 夜间阅读  |
| 纸感 | 暖白   | 长时间阅读 |

***

## 四、链接与行内

访问 [Dart 官方文档](https://dart.dev) 或阅读下文的相对表述。删除线 ~~不推荐~~ 也可以出现。

## 五、中英混排

Arolia 是一款把 Markdown 当作书籍来读的桌面应用。Typography matters：`bodyHeight`、measure、letter spacing，这些数值决定一篇长文是「读得完」还是「读得累」。

The quick brown fox jumps over the lazy dog. 中英混排时，注意数字 12345 与 English words 的间距是否自然。

***

*样张结束。把这段文字在 Arolia 里读上十分钟，再回头调 `ReadingMetrics.standard`。*
