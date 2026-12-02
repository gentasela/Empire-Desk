import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTestTranslations } from '../../../../testing/translations';
import { BarChart, ChartBar } from './bar-chart';

// Bars with simple labels: "A" / "Alpha", value 10 → "10 kg"
function bars(...values: number[]): ChartBar[] {
  return values.map((value, index) => ({
    short: String.fromCharCode(65 + index), // A, B, C…
    full: `Bar ${index + 1}`,
    value,
    valueText: `${value} kg`,
  }));
}

describe('BarChart', () => {
  let fixture: ComponentFixture<BarChart>;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [BarChart], providers: [provideTestTranslations()] });
    fixture = TestBed.createComponent(BarChart);
    el = fixture.nativeElement;
    fixture.componentRef.setInput('chartTitle', 'Weights');
    fixture.componentRef.setInput('labelHeader', 'Name');
    fixture.componentRef.setInput('valueHeader', 'Weight');
  });

  async function render(values: ChartBar[], options: Record<string, unknown> = {}): Promise<void> {
    fixture.componentRef.setInput('bars', values);
    for (const [name, value] of Object.entries(options)) fixture.componentRef.setInput(name, value);
    await fixture.whenStable();
  }

  const drawnBars = () => [...el.querySelectorAll('rect.bar')] as SVGRectElement[];
  const plot = () => el.querySelector('.plot') as HTMLElement;
  const readout = () => el.querySelector('.readout')?.textContent?.trim();
  const key = (name: string) => plot().dispatchEvent(new KeyboardEvent('keydown', { key: name }));

  // ---- Drawing ----

  it('draws one bar per value, scaled to a nice top', async () => {
    await render(bars(10, 37, 0));
    const heights = drawnBars().map((bar) => Number(bar.getAttribute('height')));
    // The plot is 200 high (240 − 12 − 28); the top is niceMax(37) = 50
    expect(heights).toEqual([40, 148, 0]);
    const ticks = [...el.querySelectorAll('text.axis')]
      .slice(0, 3)
      .map((t) => t.textContent?.trim());
    expect(ticks).toEqual(['0', '25', '50']); // 0, the middle and the top
  });

  it('uses the given format for the axis numbers', async () => {
    await render(bars(4000), { tickFormat: (value: number) => `${value} MKD` });
    expect(el.querySelector('text.axis')?.textContent?.trim()).toBe('0 MKD');
  });

  it('shows only every n-th label when there are many bars (and always the last)', async () => {
    await render(bars(...Array.from({ length: 30 }, () => 1)), { labelEvery: 5 });
    const labels = [...el.querySelectorAll('text.axis')].slice(3).map((t) => t.textContent?.trim());
    expect(labels.length).toBe(7); // bars 1, 6, 11, 16, 21, 26 and 30
  });

  it('draws horizontal bars with their value text, scaled to a fixed top', async () => {
    await render(bars(60, 30, 10), { horizontal: true, scaleTop: 100 });
    const widths = drawnBars().map((bar) => Number(bar.getAttribute('width')));
    expect(widths).toEqual([228, 114, 38]); // 380 units of space (600 − 130 − 90) × 60% / 30% / 10%
    expect([...el.querySelectorAll('text.value')].map((t) => t.textContent?.trim())).toEqual([
      '60 kg',
      '30 kg',
      '10 kg',
    ]);
  });

  it('says "No data yet." instead of drawing only zeros', async () => {
    await render(bars(0, 0));
    expect(el.textContent).toContain('No data yet.');
    expect(el.querySelector('svg')).toBeNull();
  });

  // ---- Accessibility ----

  it('has a title, hides the drawing from screen readers and gives them a table instead', async () => {
    await render(bars(10, 37));
    expect(el.querySelector('figcaption')?.textContent).toContain('Weights');
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

    const table = el.querySelector('table');
    expect(table?.classList).toContain('visually-hidden');
    expect(table?.querySelector('caption')?.textContent).toContain('Weights');
    const rows = [...table!.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((cell) => cell.textContent?.trim()).join(' '),
    ); // each cell on its own: Angular removes the spaces between tags
    expect(rows).toEqual(['Bar 1 10 kg', 'Bar 2 37 kg']);
  });

  it('is one keyboard stop with a label that explains the arrow keys', async () => {
    await render(bars(10, 37));
    expect(plot().getAttribute('tabindex')).toBe('0');
    expect(plot().getAttribute('role')).toBe('group');
    expect(plot().getAttribute('aria-label')).toBe('Weights. Use the arrow keys to read each bar.');
    expect(el.querySelector('.readout')?.getAttribute('aria-live')).toBe('polite');
  });

  // ---- The exact value on hover and focus ----

  it('shows the exact value of the bar under the mouse', async () => {
    await render(bars(10, 37));
    el.querySelectorAll('rect.hover-area')[1].dispatchEvent(new MouseEvent('mouseenter'));
    await fixture.whenStable();
    expect(readout()).toBe('Bar 2: 37 kg');
    expect(drawnBars()[1].classList).toContain('active');

    plot().dispatchEvent(new MouseEvent('mouseleave'));
    await fixture.whenStable();
    expect(readout()).toBe('');
  });

  it('moves from bar to bar with the arrow keys', async () => {
    await render(bars(10, 37, 5));
    plot().dispatchEvent(new FocusEvent('focus'));
    await fixture.whenStable();
    expect(readout()).toBe('Bar 1: 10 kg'); // focus starts at the first bar

    key('ArrowRight');
    await fixture.whenStable();
    expect(readout()).toBe('Bar 2: 37 kg');

    key('End');
    await fixture.whenStable();
    expect(readout()).toBe('Bar 3: 5 kg');
    key('ArrowRight'); // already at the end: stays
    await fixture.whenStable();
    expect(readout()).toBe('Bar 3: 5 kg');

    key('Home');
    await fixture.whenStable();
    expect(readout()).toBe('Bar 1: 10 kg');

    plot().dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(readout()).toBe('');
  });
});
