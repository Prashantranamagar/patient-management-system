import { Component, computed, input } from '@angular/core';

import { PatientStatus } from '../../../core/models/patient';

@Component({
  selector: 'app-status-badge',
  template: `<span class="status" [class]="cssClass()" data-testid="status-badge">{{ status() }}</span>`,
  styles: `
    .status {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.2rem 0.65rem 0.2rem 0.5rem;
      border-radius: 999px;
      font-size: 0.8125rem;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
    }
    .status::before {
      content: '';
      width: 0.45rem;
      height: 0.45rem;
      border-radius: 50%;
      background: currentColor;
    }
    .status-pending { color: var(--status-pending); background: var(--status-pending-bg); }
    .status-checked { color: var(--status-checked); background: var(--status-checked-bg); }
    .status-failed { color: var(--status-failed); background: var(--status-failed-bg); }
  `,
})
export class StatusBadge {
  readonly status = input.required<PatientStatus>();
  protected readonly cssClass = computed(() => `status status-${this.status().toLowerCase()}`);
}
