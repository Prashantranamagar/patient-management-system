import { Component, inject } from '@angular/core';

import { PATIENT_STATUSES, PatientStatus } from '../core/models/patient';
import { PatientStore } from '../core/state/patient.store';

const BADGE_CLASS: Record<PatientStatus, string> = {
  Pending: 'text-bg-warning',
  Checked: 'text-bg-success',
  Failed: 'text-bg-danger',
};

/**
 * Status counts across all patients. Reads PatientStore signals only: it has no parent-child
 * link to the pages that create, edit or delete patients.
 */
@Component({
  selector: 'app-status-summary',
  template: `
    <div class="d-flex flex-wrap gap-2 align-items-center" aria-label="Patient status summary" data-testid="status-summary">
      @if (store.error(); as error) {
        <span class="badge text-bg-secondary" [title]="error.message">Summary unavailable</span>
      } @else {
        @for (status of statuses; track status) {
          <span class="badge" [class]="badgeClass[status]" [attr.data-testid]="'summary-' + status">
            {{ status }}
            <span class="ms-1 fw-bold">{{ store.loaded() ? store.summary()[status] : '…' }}</span>
          </span>
        }
      }
    </div>
  `,
})
export class StatusSummary {
  protected readonly store = inject(PatientStore);
  protected readonly statuses = PATIENT_STATUSES;
  protected readonly badgeClass = BADGE_CLASS;
}
