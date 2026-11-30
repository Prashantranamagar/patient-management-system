import { Component, computed, input } from '@angular/core';

import { PatientStatus } from '../../../core/models/patient';

const BADGE_CLASS: Record<PatientStatus, string> = {
  Pending: 'text-bg-warning',
  Checked: 'text-bg-success',
  Failed: 'text-bg-danger',
};

@Component({
  selector: 'app-status-badge',
  template: `<span class="badge rounded-pill" [class]="badgeClass()" data-testid="status-badge">{{ status() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<PatientStatus>();
  protected readonly badgeClass = computed(() => BADGE_CLASS[this.status()]);
}
