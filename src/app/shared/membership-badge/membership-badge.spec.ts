import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { provideTestTranslations } from '../../../testing/translations';
import { MembershipStatus } from '../../logic/membership';
import { MembershipBadge } from './membership-badge';

describe('MembershipBadge', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
  });

  // Draw a badge for a status and return its <span>
  async function render(status: MembershipStatus) {
    const fixture = TestBed.createComponent(MembershipBadge);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    return { fixture, span: fixture.nativeElement.querySelector('span') as HTMLSpanElement };
  }

  it('shows a word and a color class, never only a color', async () => {
    const { span } = await render('EXPIRING');
    expect(span.textContent).toBe('Expiring soon');
    expect(span.className).toBe('badge badge-warning');
  });

  it('shows FROZEN in icy blue with the word "Frozen"', async () => {
    const { span } = await render('FROZEN');
    expect(span.textContent).toBe('Frozen');
    expect(span.className).toBe('badge badge-frozen');
  });

  it('is translated', async () => {
    const { fixture, span } = await render('ACTIVE');
    TestBed.inject(TranslateService).use('sq');
    await fixture.whenStable();
    expect(span.textContent).toBe('Aktiv');

    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(span.textContent).toBe('Активна');
  });
});
