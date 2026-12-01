import { Component, inject } from '@angular/core';
import { NgbToast } from '@ng-bootstrap/ng-bootstrap';

import { ToastKind, ToastService } from './toast.service';

const ICONS: Record<ToastKind, string> = {
  success: 'bi-check-circle-fill',
  warning: 'bi-exclamation-triangle-fill',
  danger: 'bi-x-circle-fill',
  info: 'bi-info-circle-fill',
};

@Component({
  selector: 'app-toast-container',
  imports: [NgbToast],
  template: `
    <div class="toast-container position-fixed bottom-0 end-0 p-3" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <ngb-toast
          [class]="'app-toast toast-' + toast.kind"
          [autohide]="true"
          [delay]="5000"
          (hidden)="toastService.dismiss(toast.id)"
          role="status"
          data-testid="toast"
        >
          <div class="d-flex align-items-start gap-2">
            <i class="bi toast-icon" [class]="icons[toast.kind]" aria-hidden="true"></i>
            <span class="flex-grow-1">{{ toast.text }}</span>
            <button type="button" class="btn-close btn-close-sm" aria-label="Dismiss" (click)="toastService.dismiss(toast.id)"></button>
          </div>
        </ngb-toast>
      }
    </div>
  `,
  styles: `
    .toast-icon { font-size: 1.05rem; line-height: 1.4; }
    .toast-success .toast-icon { color: var(--status-checked); }
    .toast-warning .toast-icon { color: var(--status-pending); }
    .toast-danger .toast-icon { color: var(--status-failed); }
    .toast-info .toast-icon { color: var(--bs-primary); }
    .btn-close-sm { font-size: 0.65rem; margin-top: 0.3rem; }
  `,
})
export class ToastContainer {
  protected readonly toastService = inject(ToastService);
  protected readonly icons = ICONS;
}
