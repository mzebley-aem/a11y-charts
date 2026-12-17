export interface LabelPoint { x: number; y: number }

export interface LabelBox { left: number; top: number; width: number; height: number }

export interface LabelObstacles {
  /** Connected runs of plotted points. A missing value ends one run. */
  lines: LabelPoint[][];
  /** Point markers and value labels. */
  boxes: LabelBox[];
}

export interface BaselineLabelLayout {
  plot: LabelBox;
  label: { width: number; height: number };
  /** Vertical position of the baseline. */
  y: number;
  /** Left edge of the label in its preferred place, beside the baseline marker. */
  preferredLeft: number;
  obstacles: LabelObstacles;
}

/** Distance from the baseline to the middle of its label. */
export const BASELINE_LABEL_OFFSET = 14;
/** Space kept between the label and everything else. */
const CLEARANCE = 2;
const SCAN_STEP = 8;

function overlapArea(a: LabelBox, b: LabelBox): number {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/** Length of the part of a segment that lies inside a box. */
function lengthInside(from: LabelPoint, to: LabelPoint, box: LabelBox): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let start = 0;
  let end = 1;
  for (const [delta, low, high] of [
    [dx, box.left - from.x, box.left + box.width - from.x],
    [dy, box.top - from.y, box.top + box.height - from.y]
  ] as const) {
    if (delta === 0) {
      if (low >= 0 || high <= 0) return 0;
      continue;
    }
    start = Math.max(start, Math.min(low / delta, high / delta));
    end = Math.min(end, Math.max(low / delta, high / delta));
  }
  return end > start ? (end - start) * Math.hypot(dx, dy) : 0;
}

/** How much of the plotted data a label box would cover. Zero means it is clear. */
export function labelCollision(box: LabelBox, { lines, boxes }: LabelObstacles): number {
  const padded = {
    left: box.left - CLEARANCE, top: box.top - CLEARANCE,
    width: box.width + CLEARANCE * 2, height: box.height + CLEARANCE * 2
  };
  let covered = 0;
  for (const line of lines) {
    for (let index = 1; index < line.length; index += 1) covered += lengthInside(line[index - 1]!, line[index]!, padded);
  }
  // Covering a point or a value hides more than covering a stretch of line.
  for (const obstacle of boxes) covered += overlapArea(padded, obstacle);
  return covered;
}

/**
 * Place the baseline label where it covers no data: just below the line beside
 * its marker, then above it, then at the right end, then anywhere along the
 * line. When nothing is clear, use the place that covers the least.
 */
export function placeBaselineLabel({ plot, label, y, preferredLeft, obstacles }: BaselineLabelLayout): { left: number; top: number } {
  const plotRight = plot.left + plot.width;
  const plotBottom = plot.top + plot.height;
  const maxLeft = Math.max(plot.left, plotRight - label.width);
  const first = Math.min(Math.max(plot.left, preferredLeft), maxLeft);
  const lefts = [first, maxLeft];
  for (let left = first + SCAN_STEP; left < maxLeft; left += SCAN_STEP) lefts.push(left);

  const below = y + BASELINE_LABEL_OFFSET - label.height / 2;
  const above = y - BASELINE_LABEL_OFFSET - label.height / 2;
  const inside = [below, above].filter((top) => top >= plot.top && top + label.height <= plotBottom);
  // When neither fits, keep as much of the label inside the plot as possible.
  const tops = inside.length > 0 ? inside : [Math.max(plot.top, Math.min(below, plotBottom - label.height))];

  let best = { left: first, top: tops[0]! };
  let least = Number.POSITIVE_INFINITY;
  for (const left of lefts) {
    for (const top of tops) {
      const covered = labelCollision({ left, top, width: label.width, height: label.height }, obstacles);
      if (covered === 0) return { left, top };
      if (covered < least) { least = covered; best = { left, top }; }
    }
  }
  return best;
}
