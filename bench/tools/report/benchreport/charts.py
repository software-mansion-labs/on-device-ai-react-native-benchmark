"""Matplotlib charts: Pareto (quality vs latency) per task per phone, plus a latency-only strip."""
from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.lines import Line2D  # noqa: E402

from .groups import Point  # noqa: E402
from .load import display_label  # noqa: E402
from .stats import pareto_front  # noqa: E402

matplotlib.rcParams.update({
    "svg.hashsalt": "bench-c6", "svg.fonttype": "none", "font.size": 9, "axes.edgecolor": "#8a8986",
    "axes.labelcolor": "#2b2b2a", "xtick.color": "#52514e", "ytick.color": "#52514e", "axes.titlesize": 11,
    "axes.grid": True, "grid.color": "#e4e3df", "grid.linewidth": 0.6, "axes.axisbelow": True,
    "axes.spines.top": False, "axes.spines.right": False,
})

# dataviz reference palette (light), fixed order; tools past slot 8 are drawn in neutral grey and carry their
# identity in the direct label only. Colour follows the tool across every chart of one report.
PALETTE = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"]
OVERFLOW = "#8a8986"
INK, INK2 = "#0b0b0b", "#52514e"
SIZE_MARKERS = {"S": "o", "M": "s", "L": "^", ">L": "D", "System": "*", "unknown": "P"}
SIZE_LABELS = {"S": "S (<= 1B)", "M": "M (1-2.5B)", "L": "L (2.5-4B)", ">L": "> L (> 4B, outside plan classes)",
               "System": "System (OS model)", "unknown": "size unknown"}


PINNED_FIRST = ("react-native-executorch",)


def tool_colors(tools: list[str]) -> dict[str, str]:
    """Fixed order: pinned tools first (RNE, the subject of the benchmark), then alphabetical. Called once per task
    with every tool of that task across all phones, so a tool keeps its colour in every chart of the task."""
    order = [t for t in PINNED_FIRST if t in tools] + sorted(t for t in tools if t not in PINNED_FIRST)
    return {t: (PALETTE[i] if i < len(PALETTE) else OVERFLOW) for i, t in enumerate(order)}


def short_label(p: Point) -> str:
    lab = display_label(p.group.sys)
    marks = list(p.flag_ids)
    if p.entry is not None and any(f.get("id") == "incomplete" for f in p.entry.get("flags", [])) and "incomplete" not in marks:
        marks.append("incomplete")
    if marks:
        lab += "  [!" + ", ".join(marks) + "]"
    return lab


def is_hollow(p: Point) -> bool:
    if p.flags:
        return True
    return bool(p.entry and any(f.get("pass") is False for f in p.entry.get("flags", [])))


def y_limits(ys: list[float], unit: str | None, higher_is_better: bool) -> tuple[float, float]:
    """Quality axis range: fractions (shown in %) always 0-100 % with a small margin; other units the data range with
    at least a 1-unit (or 10 %) span, so tied values never produce a +-0.04 axis. Inverted (top, bottom) for
    lower-is-better metrics, so up = better."""
    if unit == "fraction":
        lo, hi = -4.0, 104.0
    else:
        lo, hi = min(ys), max(ys)
        span = hi - lo
        need = max(1.0, 0.1 * max(abs(lo), abs(hi)))
        if span < need:
            mid = (lo + hi) / 2
            lo, hi = mid - need / 2, mid + need / 2
        pad = 0.08 * (hi - lo)
        lo, hi = lo - pad, hi + pad
    return (lo, hi) if higher_is_better else (hi, lo)


def pareto_steps(fx: list[float], fy: list[float], x_end: float) -> tuple[list[float], list[float]]:
    """Step line through the Pareto points (sorted by x), extended to the slowest plotted x at the best quality, so a
    single front point (all qualities tied) still draws a line."""
    fx, fy = list(fx), list(fy)
    if x_end > fx[-1]:
        fx.append(x_end)
        fy.append(fy[-1])
    elif len(fx) == 1:
        fx.append(fx[0] * 1.0001 + 1e-9)
        fy.append(fy[0])
    return fx, fy


def _overlap(a: tuple, b: tuple) -> bool:
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def label_offsets(anchors: list[tuple[float, float]], widths: list[float], height: float = 10.0,
                  step: float = 11.0, tries: int = 24, bounds: tuple | None = None) -> list[tuple[float, float]]:
    """Greedy de-overlap of direct labels in point units: each label starts at (+6, +4) from its marker and moves
    up / down in `step` increments (alternating, growing) until its box clears every label already placed and every
    marker (and stays vertically inside `bounds` = (x0, y0, x1, y1) when given). Returns the (dx, dy) offsets in input
    order."""
    order = sorted(range(len(anchors)), key=lambda i: (-anchors[i][1], anchors[i][0]))
    marks = [(x - 5, y - 5, x + 5, y + 5) for x, y in anchors]
    placed: list[tuple] = []
    out: dict[int, tuple[float, float]] = {}
    for i in order:
        x, y = anchors[i]
        cands = [4.0]
        for k in range(1, tries):
            cands += [4.0 + k * step, 4.0 - k * step]
        dy = cands[0]
        for c in cands:
            box = (x + 6, y + c, x + 6 + widths[i], y + c + height)
            inside = bounds is None or (box[1] >= bounds[1] and box[3] <= bounds[3])
            if inside and not any(_overlap(box, b) for b in placed) and not any(_overlap(box, m) for m in marks):
                dy = c
                break
        placed.append((x + 6, y + dy, x + 6 + widths[i], y + dy + height))
        out[i] = (6.0, dy)
    return [out[i] for i in range(len(anchors))]


def place_labels(fig, ax, labels: list[tuple[str, float, float]], fontsize: float = 7.5) -> None:
    """Direct labels next to the markers, staggered so none overlaps (leader line when moved off the marker)."""
    if not labels:
        return
    ax.autoscale_view()
    to_pt = 72.0 / fig.dpi
    anchors = [tuple(v * to_pt for v in ax.transData.transform((x, y))) for _, x, y in labels]
    widths = [0.52 * fontsize * len(t) for t, _, _ in labels]
    bb = ax.get_window_extent()
    bounds = (bb.x0 * to_pt, bb.y0 * to_pt, bb.x1 * to_pt, bb.y1 * to_pt)
    for (text, x, y), (dx, dy) in zip(labels, label_offsets(anchors, widths, bounds=bounds)):
        moved = abs(dy - 4.0) > 0.5
        ax.annotate(text, (x, y), xytext=(dx, dy), textcoords="offset points", fontsize=fontsize, color=INK2,
                    zorder=4, va="bottom",
                    arrowprops=dict(arrowstyle="-", color="#b5b4b0", linewidth=0.6, shrinkA=0, shrinkB=4)
                    if moved else None)


def _xerr(st: dict):
    ci = st.get("ci95")
    if not ci:
        return None
    m = st["median"]
    return [[max(0.0, m - ci[0])], [max(0.0, ci[1] - m)]]


def render(title: str, subtitle: str, points: list[Point], x_metric: str, x_label: str, colors: dict[str, str],
           out_base: Path, hollow_label: str | None = None,
           pareto_label: str = "Pareto front") -> tuple[list[Path], list[Point]]:
    """Writes <out_base>.svg / .png. Returns (files, points not plotted because they have no x value). The y value of a
    point is `quality` (a scorer metric, or a speed metric for the engine charts); `hollow_label` / `pareto_label`
    override the legend text."""
    plotted = [p for p in points if p.group.stats.get(x_metric, {}).get("median") is not None]
    missing = [p for p in points if p not in plotted]
    if not plotted:
        return [], missing
    qpts = [p for p in plotted if p.quality is not None]
    lpts = [p for p in plotted if p.quality is None]
    xs = [p.group.stats[x_metric]["median"] for p in plotted]
    logx = min(xs) > 0 and max(xs) / min(xs) > 20

    strip_h = 0.32 * len(lpts) + 0.9 if lpts else 0
    pareto_h = 4.6 if qpts else 0
    fig = plt.figure(figsize=(11, pareto_h + strip_h + 0.9))
    ratios = [r for r in (pareto_h, strip_h) if r]
    gs = fig.add_gridspec(len(ratios), 1, height_ratios=ratios, hspace=0.45)
    axes = []
    row = 0
    if qpts:
        ax = fig.add_subplot(gs[row]); axes.append(ax); row += 1
        hib = qpts[0].quality.get("higherIsBetter", True) is not False
        metric = qpts[0].quality["metric"]
        unit = qpts[0].quality.get("unit")
        scale = 100.0 if unit == "fraction" else 1.0
        labels: list[tuple[str, float, float]] = []
        for p in qpts:
            st = p.group.stats[x_metric]
            y = p.quality["value"] * scale
            ci = p.quality.get("ci95")
            yerr = [[max(0.0, y - ci[0] * scale)], [max(0.0, ci[1] * scale - y)]] if ci else None
            c = colors.get(p.group.sys.get("tool"), OVERFLOW)
            hollow = is_hollow(p)
            ax.errorbar([st["median"]], [y], xerr=_xerr(st), yerr=yerr, fmt="none", ecolor=c, elinewidth=1.2,
                        capsize=2.5, alpha=0.8, zorder=2)
            ax.plot([st["median"]], [y], linestyle="none", marker=SIZE_MARKERS.get(p.group.size_class, "P"),
                    markersize=10 if p.group.size_class == "System" else 8, markeredgewidth=1.6, markeredgecolor=c,
                    markerfacecolor="white" if hollow else c, zorder=3)
            labels.append((short_label(p), st["median"], y))
        pts = [(p.group.stats[x_metric]["median"], (1 if hib else -1) * p.quality["value"]) for p in qpts]
        front = pareto_front(pts)
        if front:
            fx, fy = pareto_steps([pts[i][0] for i in front], [qpts[i].quality["value"] * scale for i in front],
                                  max(p.group.stats[x_metric]["median"] for p in qpts))
            ax.plot(fx, fy, drawstyle="steps-post", color=INK, linewidth=1.0, linestyle="--", alpha=0.6, zorder=1)
        ax.set_ylim(*y_limits([p.quality["value"] * scale for p in qpts], unit, hib))
        ylab = f"{metric}" + (" (%)" if unit == "fraction" else f" ({unit})" if unit else "")
        if not hib:
            ylab += ", lower is better (axis inverted: up = better)"
        else:
            ylab += ", up = better"
        ax.set_ylabel(ylab)
        ax.set_xlabel(x_label + " , left = faster")
        ax.set_title(title, loc="left", color=INK, pad=16)
        ax.text(0, 1.01, subtitle, transform=ax.transAxes, fontsize=8, color=INK2, va="bottom")
        if logx:
            ax.set_xscale("log")
    if lpts:
        ax2 = fig.add_subplot(gs[row]); axes.append(ax2)
        lpts_sorted = sorted(lpts, key=lambda p: p.group.stats[x_metric]["median"])
        for i, p in enumerate(lpts_sorted):
            st = p.group.stats[x_metric]
            c = colors.get(p.group.sys.get("tool"), OVERFLOW)
            ax2.errorbar([st["median"]], [i], xerr=_xerr(st), fmt="none", ecolor=c, elinewidth=1.2, capsize=2.5)
            failed = p.group.failed > 0
            ax2.plot([st["median"]], [i], linestyle="none", marker=SIZE_MARKERS.get(p.group.size_class, "P"),
                     markersize=8, markeredgewidth=1.6, markeredgecolor=c, markerfacecolor="white" if failed else c)
        ax2.set_yticks(range(len(lpts_sorted)))
        ax2.set_yticklabels([short_label(p) + (f"  (n={p.group.stats[x_metric]['n']}"
                                               + (f", {p.group.failed}/{p.group.attempts} failed" if p.group.failed else "")
                                               + ")") for p in lpts_sorted], fontsize=7.5)
        ax2.set_ylim(-0.7, len(lpts_sorted) - 0.3)
        ax2.invert_yaxis()
        ax2.grid(axis="y", visible=False)
        ax2.set_xlabel(x_label + " , left = faster")
        sub = "No quality score: latency only" + (" (same x axis as above)" if qpts else "")
        if not qpts:
            ax2.set_title(title, loc="left", color=INK, pad=16)
            sub = subtitle
        ax2.text(0, 1.01, sub, transform=ax2.transAxes, fontsize=8, color=INK2, va="bottom")
        if logx:
            ax2.set_xscale("log")
        if qpts:
            ax2.set_xlim(axes[0].get_xlim())
    # legend outside the plot: tools, size classes, encodings
    tools_here = []
    for p in plotted:
        t = p.group.sys.get("tool")
        if t not in tools_here:
            tools_here.append(t)
    handles = [Line2D([], [], linestyle="none", marker="s", markersize=8, markerfacecolor=colors.get(t, OVERFLOW),
                      markeredgecolor=colors.get(t, OVERFLOW), label=t) for t in tools_here]
    classes = []
    for p in plotted:
        if p.group.size_class not in classes:
            classes.append(p.group.size_class)
    handles += [Line2D([], [], linestyle="none", marker=SIZE_MARKERS.get(c, "P"), markersize=8, markerfacecolor=INK2,
                       markeredgecolor=INK2, label=SIZE_LABELS.get(c, c)) for c in classes]
    handles.append(Line2D([], [], linestyle="none", marker="o", markersize=8, markerfacecolor="white",
                          markeredgecolor=INK2, markeredgewidth=1.6,
                          label=hollow_label or ("hollow = below a quality bar / incomplete" if qpts
                                                 else "hollow = has failed runs")))
    if qpts:
        handles.append(Line2D([], [], color=INK, linestyle="--", alpha=0.6, label=pareto_label))
    handles.append(Line2D([], [], color=INK2, linewidth=1.2, label="whiskers = bootstrap 95 % CI"))
    fig.legend(handles=handles, loc="upper left", bbox_to_anchor=(0.91, 0.95), frameon=False, fontsize=8)
    fig.subplots_adjust(left=0.30 if lpts else 0.08, right=0.90, top=0.90, bottom=0.08)
    if qpts:
        place_labels(fig, axes[0], labels)
    out_base.parent.mkdir(parents=True, exist_ok=True)
    files = []
    for ext in ("svg", "png"):
        f = out_base.with_suffix("." + ext)
        fig.savefig(f, bbox_inches="tight", dpi=150 if ext == "png" else None, metadata={"Date": None} if ext == "svg" else None)
        files.append(f)
    plt.close(fig)
    return files, missing
