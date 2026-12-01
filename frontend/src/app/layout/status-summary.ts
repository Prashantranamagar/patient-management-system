import { Component, inject } from '@angular/core';

import { PATIENT_STATUSES } from '../core/models/patient';
import { PatientStore } from '../core/state/patient.store';

/**
 * Live status counts across all patients, shown in the top bar. Reads PatientStore signals only:
 * it has no parent-child link to the pages that create, edit or delete patients.
 */
@Component({
  selector: 'app-status-summary',
  template: `
    @if (store.error(); as error) {
      <span class="summary-unavailable" [title]="error.message" data-testid="status-summary">
        <i class="bi bi-exclamation-triangle" aria-hidden="true"></i> Counts unavailable
      </span>
    } @else {
      <ul class="summary" aria-label="Patients by status" data-testid="status-summary">
        @for (status of statuses; track status) {
          <li class="chip" [class]="'chip-' + status.toLowerCase()" [attr.data-testid]="'summary-' + status"
              [attr.aria-label]="status + ': ' + (store.loaded() ? store.summary()[status] : 'loading')">
            <span class="dot" aria-hidden="true"></span>
            <span class="label" aria-hidden="true">{{ status }}</span>
            <span class="count tabular" aria-hidden="true" [attr.data-testid]="'summary-count-' + status">{{
              store.loaded() ? store.summary()[status] : '…'
            }}</span>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .summary {
      display: flex;
      gap: 0.4rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.6rem;
      border: 1px solid var(--app-line);
      border-radius: 999px;
      background: var(--app-surface);
      font-size: 0.8125rem;
      line-height: 1.2;
    }
    .dot {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
    }
    .label {
      color: var(--bs-secondary-color);
    }
    .count {
      font-weight: 600;
    }
    .chip-pending .dot { background: var(--status-pending); }
    .chip-checked .dot { background: var(--status-checked); }
    .chip-failed .dot { background: var(--status-failed); }
    .summary-unavailable {
      font-size: 0.8125rem;
      color: var(--bs-secondary-color);
    }
    @media (max-width: 575.98px) {
      .label { display: none; }
      .chip { padding: 0.2rem 0.5rem; }
    }
  `,
})
export class StatusSummary {
  protected readonly store = inject(PatientStore);
  protected readonly statuses = PATIENT_STATUSES;
}
