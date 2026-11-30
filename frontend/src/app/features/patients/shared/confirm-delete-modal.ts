import { Component, inject } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-confirm-delete-modal',
  template: `
    <div class="modal-header">
      <h2 class="modal-title fs-5" id="confirm-delete-title">Delete patient?</h2>
      <button type="button" class="btn-close" aria-label="Close" (click)="modal.dismiss()"></button>
    </div>
    <div class="modal-body">
      <p class="mb-0">
        <strong>{{ patientName || '(no name)' }}</strong> will be permanently deleted. This cannot be undone.
      </p>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-outline-secondary" (click)="modal.dismiss()">Cancel</button>
      <button type="button" class="btn btn-danger" (click)="modal.close(true)" data-testid="confirm-delete">
        Delete
      </button>
    </div>
  `,
})
export class ConfirmDeleteModal {
  protected readonly modal = inject(NgbActiveModal);
  /** Set by the opener through NgbModalRef.componentInstance. */
  patientName = '';
}
