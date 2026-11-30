import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, tap, throwError } from 'rxjs';

import { ApiError } from '../api/api-error';
import { PatientService } from '../api/patient.service';
import { Patient, PatientInput, StatusSummary, UpsertBatchResult } from '../models/patient';

/**
 * App-wide patient state, held in signals.
 *
 * Holds every patient (plain GET /patients) so the status summary covers all of them.
 * All create/edit/delete/import calls go through here and patch the list from the API's
 * response, so anything reading `summary` or `version` updates at once, with no reload or polling.
 */
@Injectable({ providedIn: 'root' })
export class PatientStore {
  private readonly api = inject(PatientService);

  private readonly patientsState = signal<readonly Patient[]>([]);
  private readonly loadedState = signal(false);
  private readonly errorState = signal<ApiError | null>(null);
  private readonly versionState = signal(0);

  readonly patients = this.patientsState.asReadonly();
  readonly loaded = this.loadedState.asReadonly();
  readonly error = this.errorState.asReadonly();
  /** Increments after every successful change, so paged views know to re-fetch. */
  readonly version = this.versionState.asReadonly();

  readonly summary = computed<StatusSummary>(() => {
    const counts: StatusSummary = { Pending: 0, Checked: 0, Failed: 0 };
    for (const patient of this.patientsState()) {
      counts[patient.status] += 1;
    }
    return counts;
  });

  load(): void {
    this.errorState.set(null);
    this.api.list().subscribe({
      next: (patients) => {
        this.patientsState.set(patients);
        this.loadedState.set(true);
      },
      error: (error: ApiError) => this.errorState.set(error),
    });
  }

  create(input: PatientInput): Observable<Patient> {
    return this.api.create(input).pipe(tap((patient) => this.upsertLocal([patient])));
  }

  update(id: number, input: PatientInput): Observable<Patient> {
    return this.api.update(id, input).pipe(tap((patient) => this.upsertLocal([patient])));
  }

  remove(id: number): Observable<void> {
    return this.api.delete(id).pipe(
      tap(() => this.removeLocal(id)),
      catchError((error: ApiError) => {
        // Already gone on the server: drop it here too, then report the error.
        if (error.status === 404) {
          this.removeLocal(id);
        }
        return throwError(() => error);
      }),
    );
  }

  importBatch(items: readonly unknown[]): Observable<UpsertBatchResult> {
    return this.api.upsertBatch(items).pipe(tap((result) => this.upsertLocal(result.success)));
  }

  private upsertLocal(changed: readonly Patient[]): void {
    if (changed.length === 0) {
      return;
    }
    this.patientsState.update((current) => {
      const byId = new Map(current.map((patient) => [patient.id, patient]));
      for (const patient of changed) {
        byId.set(patient.id, patient);
      }
      return [...byId.values()].sort((a, b) => a.id - b.id);
    });
    this.bumpVersion();
  }

  private removeLocal(id: number): void {
    this.patientsState.update((current) => current.filter((patient) => patient.id !== id));
    this.bumpVersion();
  }

  private bumpVersion(): void {
    this.versionState.update((version) => version + 1);
  }
}

