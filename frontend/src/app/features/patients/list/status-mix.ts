import { Component, computed, inject } from '@angular/core';

import { PATIENT_STATUSES, PatientStatus } from '../../../core/models/patient';
import { PatientStore } from '../../../core/state/patient.store';

interface Segment {
  status: PatientStatus;
  count: number;
  percent: number;
}

/** Proportion of all patients in each status, as one segmented bar with a legend. */
@Component({
  selector: 'app-status-mix',
  template: `
    <section class="panel mix" aria-labelledby="mix-title">
      <div class="mix-head">
        <h2 id="mix-title" class="mix-title">Status mix</h2>
        <span class="mix-total tabular">
          @if (store.loaded()) {
            {{ total() }} {{ total() === 1 ? 'patient' : 'patients' }}
          } @else {
            Loading…
          }
        </span>
      </div>

      <div class="bar" role="img" [attr.aria-label]="ariaLabel()">
        @if (total() > 0) {
          @for (segment of segments(); track segment.status) {
            @if (segment.count > 0) {
              <span class="seg" [class]="'seg seg-' + segment.status.toLowerCase()" [style.flex-grow]="segment.count"></span>
            }
          }
        }
      </div>

      <dl class="legend">
        @for (segment of segments(); track segment.status) {
          <div class="legend-item">
            <dt><span class="dot" [class]="'dot dot-' + segment.status.toLowerCase()"></span>{{ segment.status }}</dt>
            <dd class="tabular">
              <span class="legend-count">{{ store.loaded() ? segment.count : '–' }}</span>
              @if (total() > 0) {
                <span class="legend-pct">{{ segment.percent }}%</span>
              }
            </dd>
          </div>
        }
      </dl>
    </section>
  `,
  styles: `
    .mix { padding: 1.25rem 1.25rem 1rem; margin-bottom: 1.5rem; }
    .mix-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-bottom: 0.85rem; }
    .mix-title { font-size: 1rem; margin: 0; }
    .mix-total { color: var(--bs-secondary-color); font-size: 0.875rem; }
    .bar {
      display: flex;
      gap: 3px;
      height: 0.75rem;
      border-radius: 999px;
      overflow: hidden;
      background: var(--app-surface-muted);
      border: 1px solid var(--app-line);
    }
    .seg { flex-basis: 0; min-width: 0.4rem; transition: flex-grow 0.4s ease; }
    .seg-pending, .dot-pending { background: var(--status-pending); }
    .seg-checked, .dot-checked { background: var(--status-checked); }
    .seg-failed, .dot-failed { background: var(--status-failed); }
    .legend { display: flex; flex-wrap: wrap; gap: 0.5rem 2.5rem; margin: 1rem 0 0; }
    .legend-item { display: flex; flex-direction: column; gap: 0.15rem; }
    dt { display: flex; align-items: center; gap: 0.45rem; font-weight: 400; font-size: 0.8125rem; color: var(--bs-secondary-color); }
    dd { margin: 0; display: flex; align-items: baseline; gap: 0.5rem; }
    .legend-count { font-size: 1.375rem; font-weight: 600; line-height: 1.2; }
    .legend-pct { font-size: 0.8125rem; color: var(--bs-secondary-color); }
    .dot { width: 0.55rem; height: 0.55rem; border-radius: 50%; }
    @media (prefers-reduced-motion: reduce) { .seg { transition: none; } }
  `,
})
export class StatusMix {
  protected readonly store = inject(PatientStore);

  protected readonly total = computed(() => {
    const summary = this.store.summary();
    return summary.Pending + summary.Checked + summary.Failed;
  });

  protected readonly segments = computed<Segment[]>(() => {
    const summary = this.store.summary();
    const total = this.total();
    return PATIENT_STATUSES.map((status) => ({
      status,
      count: summary[status],
      percent: total ? Math.round((summary[status] / total) * 100) : 0,
    }));
  });

  protected readonly ariaLabel = computed(() =>
    this.segments()
      .map((segment) => `${segment.status} ${segment.count}`)
      .join(', '),
  );
}
