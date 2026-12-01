import { Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-confirm-delete-modal',
  template: `
    <div class="modal-body p-4">
      <div class="d-flex gap-3">
        <span class="danger-icon" aria-hidden="true"><i class="bi bi-trash3"></i></span>
        <div>
          <h2 class="fs-5 mb-2" id="confirm-delete-title">Delete {{ patientName || 'this patient' }}?</h2>
          <p class="text-body-secondary mb-0">The record and its check details are removed for good. This can’t be undone.</p>
        </div>
      </div>
    </div>
    <div class="modal-footer border-0 pt-0 px-4 pb-4">
      <button type="button" class="btn btn-outline-secondary" (click)="modal.dismiss()">Cancel</button>
      <button type="button" class="btn btn-danger" (click)="modal.close(true)" data-testid="confirm-delete">Delete patient</button>
    </div>
  `,
  styles: `
    .danger-icon {
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      width: 2.75rem;
      height: 2.75rem;
      border-radius: 50%;
      background: var(--status-failed-bg);
      color: var(--status-failed);
      font-size: 1.2rem;
    }
  `,
})
export class ConfirmDeleteModal {
  protected readonly modal = inject(NgbActiveModal);
  /** Set by the opener through NgbModalRef.componentInstance. */
  patientName = '';
}
