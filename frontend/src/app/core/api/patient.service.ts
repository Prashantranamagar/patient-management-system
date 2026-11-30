import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Patient, PatientInput, PatientPage, PatientQuery, UpsertBatchResult } from '../models/patient';
import { toApiError } from './api-error';

/** Typed access to the Patient API. Every error is rethrown as an ApiError. */
@Injectable({ providedIn: 'root' })
export class PatientService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/patients`;

  list(): Observable<Patient[]> {
    return this.http.get<Patient[]>(this.baseUrl).pipe(catchError(rethrowAsApiError));
  }

  listPage(query: PatientQuery): Observable<PatientPage> {
    let params = new HttpParams().set('page', query.page).set('per_page', query.perPage);
    if (query.search) {
      params = params.set('search', query.search);
    }
    return this.http.get<PatientPage>(this.baseUrl, { params }).pipe(catchError(rethrowAsApiError));
  }

  get(id: number): Observable<Patient> {
    return this.http.get<Patient>(`${this.baseUrl}/${id}`).pipe(catchError(rethrowAsApiError));
  }

  create(input: PatientInput): Observable<Patient> {
    return this.http.post<Patient>(this.baseUrl, input).pipe(catchError(rethrowAsApiError));
  }

  update(id: number, input: PatientInput): Observable<Patient> {
    return this.http.put<Patient>(`${this.baseUrl}/${id}`, input).pipe(catchError(rethrowAsApiError));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`).pipe(catchError(rethrowAsApiError));
  }

  /** Items are sent as given: the server validates each one and reports failures. */
  upsertBatch(items: readonly unknown[]): Observable<UpsertBatchResult> {
    return this.http
      .post<UpsertBatchResult>(`${this.baseUrl}/upsert-batch`, items)
      .pipe(catchError(rethrowAsApiError));
  }
}

function rethrowAsApiError(error: unknown): Observable<never> {
  return throwError(() => toApiError(error));
}
