import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { provideTestTranslations } from '../../../testing/translations';
import { PasswordToggle } from './password-toggle';

// A tiny page that uses the toggle the same way the login page does
@Component({
  imports: [PasswordToggle],
  template: `
    <form (submit)="submits = submits + 1; $event.preventDefault()">
      <input id="pw" [type]="show() ? 'text' : 'password'" />
      <app-password-toggle controls="pw" [(visible)]="show" />
    </form>
  `,
})
class TestHost {
  readonly show = signal(false);
  submits = 0; // how many times the form was submitted
}

describe('PasswordToggle', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
  });

  async function render() {
    const fixture = TestBed.createComponent(TestHost);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      input: el.querySelector('#pw') as HTMLInputElement,
      button: el.querySelector('app-password-toggle button') as HTMLButtonElement,
    };
  }

  it('shows and hides the password, with aria-pressed', async () => {
    const { fixture, input, button } = await render();
    expect(input.type).toBe('password'); // hidden at start
    expect(button.getAttribute('aria-pressed')).toBe('false');

    button.click(); // show
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-pressed')).toBe('true');

    button.click(); // hide again
    await fixture.whenStable();
    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('is a type="button", so it does not submit the form', async () => {
    const { fixture, button } = await render();
    expect(button.type).toBe('button');

    button.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.submits).toBe(0);
  });

  it('points to the input it controls', async () => {
    const { button } = await render();
    expect(button.getAttribute('aria-controls')).toBe('pw');
  });

  it('has a translated label', async () => {
    const { fixture, button } = await render();
    expect(button.getAttribute('aria-label')).toBe('Show password');

    TestBed.inject(TranslateService).use('sq');
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Shfaq fjalëkalimin');

    TestBed.inject(TranslateService).use('mk');
    await fixture.whenStable();
    expect(button.getAttribute('aria-label')).toBe('Прикажи ја лозинката');
  });
});
