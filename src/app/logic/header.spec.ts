import { accountInitials, FIT_SLACK, fitsInOneRow, nextMenuIndex } from './header';

describe('fitsInOneRow', () => {
  it('adds up the parts and the gaps between them', () => {
    // 300 + 500 + 40 + 2 gaps of 16 = 872 (+ slack 16 = 888)
    expect(fitsInOneRow(1000, [300, 500, 40], 16)).toBe(true);
    expect(fitsInOneRow(888, [300, 500, 40], 16)).toBe(true); // exactly enough
    expect(fitsInOneRow(887, [300, 500, 40], 16)).toBe(false); // one pixel short
  });

  it('keeps a little room free so it never sits on the edge', () => {
    expect(fitsInOneRow(100, [100], 16)).toBe(false);
    expect(fitsInOneRow(100 + FIT_SLACK, [100], 16)).toBe(true);
  });

  it('a longer language needs more room', () => {
    const english = [260, 610, 40]; // brand, links, account (measured)
    const macedonian = [260, 790, 40];
    expect(fitsInOneRow(1000, english, 16)).toBe(true);
    expect(fitsInOneRow(1000, macedonian, 16)).toBe(false);
  });
});

describe('accountInitials', () => {
  it('takes the first letters of the email name', () => {
    expect(accountInitials('arta.berisha@empire-desk.test')).toBe('AB');
    expect(accountInitials('owner@empire-desk.test')).toBe('O');
    expect(accountInitials('elena_ristova@empire-desk.test')).toBe('ER');
  });

  it('skips parts without letters', () => {
    expect(accountInitials('desk-2@empire-desk.test')).toBe('D');
    expect(accountInitials('123@empire-desk.test')).toBe('?');
  });
});

describe('nextMenuIndex', () => {
  it('moves down and up and wraps around', () => {
    expect(nextMenuIndex(0, 'ArrowDown', 4)).toBe(1);
    expect(nextMenuIndex(3, 'ArrowDown', 4)).toBe(0); // last → first
    expect(nextMenuIndex(0, 'ArrowUp', 4)).toBe(3); // first → last
  });

  it('jumps to the first and last item', () => {
    expect(nextMenuIndex(2, 'Home', 4)).toBe(0);
    expect(nextMenuIndex(0, 'End', 4)).toBe(3);
  });

  it('ignores other keys and empty menus', () => {
    expect(nextMenuIndex(1, 'Tab', 4)).toBeNull();
    expect(nextMenuIndex(0, 'ArrowDown', 0)).toBeNull();
  });
});
