import { Injectable, inject } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { EMPTY, Observable, catchError, from, map, switchMap } from 'rxjs';

import { ApiError } from '../../../core/api/api-error';
import { Patient } from '../../../core/models/patient';
import { PatientStore } from '../../../core/state/patient.store';
import { ToastService } from '../../../core/ui/toast.service';
import { ConfirmDeleteModal } from './confirm-delete-modal';

/** Delete flow shared by the list and detail pages: confirm, delete, report. */
@Injectable({ providedIn: 'root' })
export class PatientActions {
  private readonly modal = inject(NgbModal);
  private readonly store = inject(PatientStore);
  private readonly toasts = inject(ToastService);

  /** Emits true once the patient is deleted; completes without emitting if cancelled or failed. */
  confirmAndDelete(patient: Pick<Patient, 'id' | 'name'>): Observable<true> {
    const ref = this.modal.open(ConfirmDeleteModal, { ariaLabelledBy: 'confirm-delete-title', centered: true });
    const dialog: ConfirmDeleteModal = ref.componentInstance;
    dialog.patientName = patient.name;

    return from(ref.result.then(() => true, () => false)).pipe(
      switchMap((confirmed) => (confirmed ? this.store.remove(patient.id) : EMPTY)),
      map(() => {
        this.toasts.show(`Deleted ${patient.name || 'patient'}`, 'info');
        return true as const;
      }),
      catchError((error: ApiError) => {
        this.toasts.show(error.message, 'danger');
        return EMPTY;
      }),
    );
  }
}
