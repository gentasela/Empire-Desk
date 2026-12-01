import { Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MembershipStatus, statusBadge } from '../../logic/membership';

// A small pill showing a membership status: colored border AND a word
// ("Active", "Expired"...), so it never depends on color alone.
@Component({
  selector: 'app-membership-badge',
  imports: [TranslatePipe], // translate in the template
  // e.g. class="badge badge-success" and the text "Active"
  template: `<span [class]="'badge badge-' + badge().tone">{{
    badge().labelKey | translate
  }}</span>`,
  styleUrl: './membership-badge.scss',
})
export class MembershipBadge {
  readonly status = input.required<MembershipStatus>(); // from the backend

  // Color and text for this status (the rule is in logic/membership.ts)
  protected readonly badge = computed(() => statusBadge(this.status()));
}
