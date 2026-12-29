# PlotLedger

[Compare two drawings](https://samuelnnorto-crypto.github.io/plotledger-dxf/) · [Watch 23 seconds](https://samuelnnorto-crypto.github.io/plotledger-dxf/docs/Walkthrough.mp4) · [Open the case study](docs/Case-study.pdf) · [Download the workbook](https://samuelnnorto-crypto.github.io/plotledger-dxf/docs/Estimate.xlsx) · [中文说明](#中文说明)

Both drawings contain 109 supported entities. A count would miss the larger terrace. PlotLedger measures the difference, applies an editable rate and keeps the original object handles beside the estimate.

![Drawing overlay, editable terrace rate and a five-line cost schedule](docs/preview.png)

## Reprice a change

1. Open **Terrace** and compare **A · Original** with **B · Revised**. Handle `A1` grew from 8.844 to 11.924 m². The extra 3.08 m² costs $246.40 at $80/m².
2. Set the rate to `100`. That line becomes $308.00. The net goes from **$435.60 to $497.20**.
3. Pick **Storage** and choose **Include**. Its smaller footprint gives a $134.00 credit. The revised net is **$363.20**.
4. Export Excel. `Estimate` shows quantities, formulas and decisions. `Trace` contains the handles of every measured object on affected layers. `Basis` lists units, assumptions and skipped entities.

The downloadable workbook uses the opening scenario. All rates are fictional USD examples. Taxes, waste and overhead are outside this estimate.

| Layer | Basis | Change | Rate | Opening decision |
| --- | --- | ---: | ---: | --- |
| Terrace | Area | +3.080 m² | $80.00 | Include |
| Screen | Length | +0.680 m | $65.00 | Include |
| Benches | Count | +1 | $145.00 | Include |
| Storage | Area | -0.536 m² | $250.00 | Review |
| Planter | Count | -1 | $48.00 | Review |

## Bring a drawing pair

Open `index.html` directly. Choose **Open DXF pair** and select two aligned ASCII files. Try [revision A](examples/studio-A.dxf) and [revision B](examples/studio-B.dxf). Imported drawings start with blank rates and every line on review. Changing a line's measurement basis clears its previous rate. Export before closing the tab.

- Geometry is normalized to millimetres. Missing units require an explicit choice. Supported model-space objects include LINE, straight LWPOLYLINE, CIRCLE and ARC. Text and supported dimensions provide context only.
- A 0.01 mm comparison grid matches identical geometry. Unique handles help pair edited entities. Quantities come from each layer independently, so a changed handle does not determine the cost.
- The schedule rounds the two quantities to 0.001 before subtracting. Each extended amount rounds to the nearest cent. Only included lines enter the net.
- Possible overlapping bounds and duplicate shapes are flagged within each affected layer. This is a conservative screen. It does not calculate polygon unions or check every trade against other layers. Confirm scale, scope and quantities manually.
- Convert DWG first. Blocks, hatches, curved polylines, 3D and paper space are outside scope. Limit each file to 8 MB, 10,000 supported entities and 65,000 vertices. A comparison supports up to 350 changed layers.

## Rebuild and verify

The committed HTML is standalone. Rebuild with Python 3.10+ and run the geometry and pricing tests with Node.js 22+ from the repository root.

```sh
python build.py
node --test tests/geometry.test.cjs tests/price.test.cjs
python -m pip install openpyxl
python tests/workbook.py
```

The 31 tests cover geometry matching, duplicate quantities, unit overrides, credits, changed layers and safe workbook strings. [The DXF reader and synthetic studio](https://github.com/samuelnnorto-crypto/linedelta-dxf) are shared with my LineDelta project. PlotLedger adds the measurement decisions, rate controls and spreadsheet writer. The font and fflate notices are in [assets](assets). Independent demonstration built with AI assistance.

---

## 中文说明

[打开中文演示](https://samuelnnorto-crypto.github.io/plotledger-dxf/?lang=zh) · [23 秒操作短片](https://samuelnnorto-crypto.github.io/plotledger-dxf/docs/Walkthrough.mp4) · [英文案例](docs/Case-study.pdf) · [下载 Excel](https://samuelnnorto-crypto.github.io/plotledger-dxf/docs/Estimate.xlsx)

两版图纸都包含 109 个受支持图元，露台面积却变了。PlotLedger 按图层计量、复核单价，并在报价明细中保留图元编号。

### 试算一次变更

1. 选中露台，对照原图 A 与修改图 B。图元 `A1` 的面积从 8.844 增至 11.924 平方米。新增 3.08 平方米，按每平方米 80 美元计，增加 246.40 美元。
2. 把露台单价改成 100。本项变成 308 美元，合计从 **435.60 变为 497.20 美元**。
3. 点选储物柜，选择计入。减少的 0.536 平方米按每平方米 250 美元扣减 134 美元，净变更为 **363.20 美元**。
4. 导出 Excel。`Estimate` 是含公式的变更明细，`Trace` 列出变更层上的计量对象及来源编号，`Basis` 保留单位、假设和跳过的图元。

随附工作簿保留初始方案，露台、屏风和长椅计入，储物柜和花池待复核。示例均为虚构美元单价，未计入税费、损耗和管理费。

### 导入和限制

可直接打开 `index.html`，选择两份坐标已对齐的文本 DXF。可用[原图](examples/studio-A.dxf)和[修改图](examples/studio-B.dxf)练习。重新导入时单价留空，全部项目待复核。更换计量方式会清空旧单价。关闭网页前请导出。

- 内部使用毫米。无单位图纸需手动指定。计量对象为模型空间中的直线、直边轻量多段线、圆和圆弧。文字和支持的尺寸仅供定位。
- 用 0.01 毫米网格匹配几何，结合唯一图元编号定位改动。各图层在两版图纸中分别计量。原量和新量先保留三位小数，再计算差值。每行金额保留到美分，仅计入项参与合计。
- 同层包围框相交和重复几何会触发复核。不会自动合并重叠多边形，也不覆盖跨图层重复计量。对外报价前请人工核对比例和范围。
- DWG 请先转为 DXF。暂不计图块、填充、带弧多段线、三维对象和布局空间。单份上限为 8 MB、10,000 个受支持图元及 65,000 个顶点，每次最多处理 350 个变更层。

### 构建与测试

上方命令用 Python 3.10 以上版本重建离线网页，用 Node.js 22 以上版本运行 31 项测试，再用 openpyxl 读取工作簿。项目沿用 LineDelta 的图纸解析和虚构工作室案例，新增计量决策、报价和工作簿导出。字体与压缩库许可见 assets。作品由 AI 辅助开发，属于独立演示。

