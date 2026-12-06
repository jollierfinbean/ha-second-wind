// Grid layout for widgets: width/height in cells, columns per view.
//
// Done in JS rather than CSS because the target browsers differ a lot: CSS grid exists only from
// iOS 10.3 / Chrome 57, and CSS variables only from iOS 9.3. With grid, widgets get
// grid-column/grid-row spans. Without it, flexbox widths are computed as percentages and
// heights as min-heights, which gives the same layout apart from vertical packing.

export var ROW_HEIGHT = 96; // px per height unit
export var GAP = 10;        // px, must match .grid gap in style.css
var MIN_COL_WIDTH = 170;    // px, columns never get narrower than this
var AUTO_COL_WIDTH = 220;   // px, target column width when the view sets no column count

var hasGrid = typeof document.createElement("div").style.gridTemplateColumns === "string";

export function columnCount(container: HTMLElement, wanted?: number | null): number {
  var width = container.clientWidth || window.innerWidth;
  var fit = Math.max(1, Math.floor((width + GAP) / (MIN_COL_WIDTH + GAP)));
  if (wanted) return Math.min(wanted, fit);
  return Math.max(1, Math.floor((width + GAP) / (AUTO_COL_WIDTH + GAP)));
}

/**
 * Lay out one .grid element. Each child may carry data-w / data-h (default 1);
 * data-w="full" spans the whole row (headings).
 */
export function layoutGrid(grid: HTMLElement, wantedColumns?: number | null) {
  var cols = columnCount(grid, wantedColumns);
  var children = grid.children;

  if (hasGrid) {
    grid.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
  }

  for (var i = 0; i < children.length; i++) {
    var c = children[i] as HTMLElement;
    var full = c.getAttribute("data-w") === "full";
    var w = full ? cols : Math.min(parseInt(c.getAttribute("data-w") || "", 10) || 1, cols);
    var h = parseInt(c.getAttribute("data-h") || "", 10) || 1;
    var minHeight = full ? "" : h * ROW_HEIGHT + (h - 1) * GAP + "px";

    // Min-height on the item rather than grid-auto-rows, so heading rows stay compact.
    c.style.minHeight = minHeight;
    if (hasGrid) {
      c.style.gridColumn = full ? "1 / -1" : "span " + w;
      c.style.gridRow = full ? "" : "span " + h;
    } else {
      // Flex fallback: .grid has margin -GAP/2 and children margin GAP/2.
      c.style.width = "calc(" + (w / cols) * 100 + "% - " + GAP + "px)";
    }
  }

  var bigs = grid.querySelectorAll<HTMLElement>(".big");
  for (var j = 0; j < bigs.length; j++) fitText(bigs[j]);
}

/**
 * Shrink an element's font until its (single-line) text fits its width. The CSS size
 * (which grows with card height) is the upper bound. No container queries or vw tricks,
 * because old browsers have neither.
 */
export function fitText(node: HTMLElement) {
  node.style.fontSize = "";
  if (!node.clientWidth) return; // not in the DOM / hidden yet
  var size = parseFloat(window.getComputedStyle(node).fontSize);
  while (node.scrollWidth > node.clientWidth && size > 14) {
    size -= 2;
    node.style.fontSize = size + "px";
  }
}
