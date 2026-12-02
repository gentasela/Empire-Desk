import { Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { barSize, niceMax } from '../../../logic/stats';

// One bar: a short label under it, a full label for the value line and the table,
// the number, and the number as text (e.g. "45,000 MKD")
export interface ChartBar {
  short: string; // "Dec"
  full: string; // "December 2026"
  value: number; // 45000
  valueText: string; // "45,000 MKD"
}

// The size of the drawing (SVG units; the SVG is scaled to the box it's in)
const WIDTH = 600;
const VERTICAL_HEIGHT = 240;
const ROW_HEIGHT = 40; // horizontal bars: one row per bar
// Space around the bars for the axis numbers (left) and the labels (bottom)
const PAD = { top: 12, right: 8, bottom: 28, left: 64 };
// Horizontal bars: label column on the left, value text on the right
const H_LABEL = 130;
const H_VALUE = 90;

// A simple bar chart, drawn by hand as SVG (no chart library).
// - vertical: bars stand up, numbers on a left axis (revenue, check-ins, weekdays)
// - horizontal: one row per bar with its value text (plan mix)
// Accessibility: the drawing is hidden from screen readers; they get a real table instead.
// Mouse hover, or the arrow keys on the focused chart, show a bar's exact value.
@Component({
  selector: 'app-bar-chart',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './bar-chart.html',
  styleUrl: './bar-chart.scss',
})
export class BarChart {
  readonly chartTitle = input.required<string>(); // shown as the heading and the table caption
  readonly bars = input.required<ChartBar[]>();
  readonly labelHeader = input.required<string>(); // first column of the table, e.g. "Month"
  readonly valueHeader = input.required<string>(); // second column, e.g. "Revenue"
  readonly horizontal = input(false);
  readonly labelEvery = input(1); // vertical: show every n-th label (30 days → every 5th)
  readonly scaleTop = input<number | null>(null); // a fixed top (e.g. 100 for percentages)
  readonly tickFormat = input<(value: number) => string>(String); // axis numbers

  protected readonly width = WIDTH;
  protected readonly pad = PAD;

  // The bar the mouse is on, or the arrow keys moved to (null = none)
  protected readonly active = signal<number | null>(null);

  // No bar has a value: show "No data yet" instead of an empty drawing
  protected readonly empty = computed(() => this.bars().every((bar) => bar.value === 0));

  // The top of the scale: fixed, or a "nice" number above the biggest bar (37 → 50)
  protected readonly top = computed(
    () => this.scaleTop() ?? niceMax(Math.max(0, ...this.bars().map((bar) => bar.value))),
  );

  // The height of the whole drawing
  protected readonly height = computed(() =>
    this.horizontal() ? this.bars().length * ROW_HEIGHT : VERTICAL_HEIGHT,
  );

  // ---- Vertical bars ----

  private readonly plotHeight = VERTICAL_HEIGHT - PAD.top - PAD.bottom; // space for the bars
  private readonly plotWidth = WIDTH - PAD.left - PAD.right;

  // x, y, width and height of every vertical bar (SVG y goes DOWN, so a bar starts at its top)
  protected readonly columns = computed(() => {
    const slot = this.plotWidth / Math.max(1, this.bars().length); // the space for one bar
    return this.bars().map((bar, index) => {
      const size = barSize(bar.value, this.top(), this.plotHeight);
      return {
        x: PAD.left + index * slot + slot * 0.15, // a small gap on both sides
        width: slot * 0.7,
        y: PAD.top + this.plotHeight - size,
        height: size,
        labelX: PAD.left + index * slot + slot / 2, // the middle of the slot
        showLabel: index % this.labelEvery() === 0 || index === this.bars().length - 1,
      };
    });
  });

  // Three grid lines with their numbers: 0, the middle and the top
  protected readonly ticks = computed(() =>
    [0, this.top() / 2, this.top()].map((value) => ({
      y: PAD.top + this.plotHeight - barSize(value, this.top(), this.plotHeight),
      text: this.tickFormat()(value),
    })),
  );

  // ---- Horizontal bars ----

  protected readonly hLabel = H_LABEL;
  private readonly hSpace = WIDTH - H_LABEL - H_VALUE; // space for the longest bar

  protected readonly rows = computed(() =>
    this.bars().map((bar, index) => {
      const length = barSize(bar.value, this.top(), this.hSpace);
      return {
        y: index * ROW_HEIGHT + 8, // the bar's top, with a small gap above
        height: ROW_HEIGHT - 16,
        textY: index * ROW_HEIGHT + ROW_HEIGHT / 2, // the middle of the row, for the texts
        length,
        valueX: H_LABEL + length + 8, // the value text right after the bar
      };
    }),
  );

  // ---- Showing one bar's exact value ----

  // The line above the drawing: "December 2026: 45,000 MKD"
  protected readonly readout = computed(() => {
    const index = this.active();
    const bar = index === null ? null : this.bars()[index];
    return bar ? `${bar.full}: ${bar.valueText}` : '';
  });

  // Arrow keys move between the bars (Home / End: first / last)
  protected onKey(event: KeyboardEvent): void {
    const last = this.bars().length - 1;
    const current = this.active() ?? 0;
    const moves: Record<string, number> = {
      ArrowRight: Math.min(last, current + 1),
      ArrowDown: Math.min(last, current + 1),
      ArrowLeft: Math.max(0, current - 1),
      ArrowUp: Math.max(0, current - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault(); // don't scroll the page
      this.active.set(moves[event.key]);
    }
  }

  // The chart got the keyboard focus: start at the first bar
  protected onFocus(): void {
    if (this.active() === null) this.active.set(0);
  }
}
