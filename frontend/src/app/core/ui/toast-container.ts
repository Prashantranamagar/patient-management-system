import { Component, inject } from '@angular/core';
import { NgbToast } from '@ng-bootstrap/ng-bootstrap';

import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-container',
  imports: [NgbToast],
  template: `
    <div class="toast-container position-fixed bottom-0 end-0 p-3" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <ngb-toast
          [class]="'text-bg-' + toast.kind"
          [autohide]="true"
          [delay]="5000"
          (hidden)="toastService.dismiss(toast.id)"
          role="status"
          data-testid="toast"
        >
          {{ toast.text }}
        </ngb-toast>
      }
    </div>
  `,
})
export class ToastContainer {
  protected readonly toastService = inject(ToastService);
}
