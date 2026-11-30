import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../environments/environment';
import { Patient, PatientInput, PatientStatus } from '../models/patient';
import { PatientStore } from './patient.store';

const URL = `${environment.apiBaseUrl}/patients`;

function patient(id: number, status: PatientStatus): Patient {
  return {
    id,
    name: `Patient ${String.fromCharCode(64 + id)}`,
    age: 40,
    notes: null,
    check_datetime: '2026-11-10T09:30:00',
    blood_group: null,
    status,
    created_at: '2026-11-10T09:31:12',
    updated_at: '2026-11-10T09:31:12',
  };
}

const INPUT: PatientInput = { name: 'Jane', age: 150, notes: null, check_datetime: '2026-11-10T09:30:00Z', blood_group: null };

describe('PatientStore', () => {
  let store: PatientStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(PatientStore);
    http = TestBed.inject(HttpTestingController);

    store.load();
    http.expectOne(URL).flush([patient(1, 'Pending'), patient(2, 'Checked'), patient(3, 'Failed'), patient(4, 'Pending')]);
  });

  afterEach(() => http.verify());

  it('summarises all patients by status after loading', () => {
    expect(store.loaded()).toBe(true);
    expect(store.summary()).toEqual({ Pending: 2, Checked: 1, Failed: 1 });
  });

  it('counts a created patient with the status the server returned', () => {
    const versionBefore = store.version();
    store.create(INPUT).subscribe();
    const request = http.expectOne({ method: 'POST', url: URL });
    expect(request.request.body).toEqual(INPUT);
    request.flush(patient(5, 'Failed'));

    expect(store.summary()).toEqual({ Pending: 2, Checked: 1, Failed: 2 });
    expect(store.version()).toBe(versionBefore + 1);
  });

  it('moves a patient between counts when an edit changes its status', () => {
    store.update(1, INPUT).subscribe();
    http.expectOne({ method: 'PUT', url: `${URL}/1` }).flush(patient(1, 'Failed'));

    expect(store.summary()).toEqual({ Pending: 1, Checked: 1, Failed: 2 });
    expect(store.patients().length).toBe(4);
  });

  it('drops a deleted patient from the counts', () => {
    store.remove(2).subscribe();
    http.expectOne({ method: 'DELETE', url: `${URL}/2` }).flush(null, { status: 204, statusText: 'No Content' });

    expect(store.summary()).toEqual({ Pending: 2, Checked: 0, Failed: 1 });
  });

  it('drops a patient that the server says is already gone, and still reports the error', () => {
    let status: number | undefined;
    store.remove(3).subscribe({ error: (error: { status: number }) => (status = error.status) });
    http.expectOne(`${URL}/3`).flush({ message: 'Patient 3 not found' }, { status: 404, statusText: 'Not Found' });

    expect(status).toBe(404);
    expect(store.summary()).toEqual({ Pending: 2, Checked: 1, Failed: 0 });
  });

  it('applies only the successful items of a batch import', () => {
    store.importBatch([{ id: 4 }, { name: 'New' }, { id: 99 }]).subscribe();
    http.expectOne({ method: 'POST', url: `${URL}/upsert-batch` }).flush({
      success: [patient(4, 'Checked'), patient(5, 'Pending')],
      failed: [{ item: { id: 99 }, reason: 'not found' }],
    });

    expect(store.summary()).toEqual({ Pending: 2, Checked: 2, Failed: 1 });
    expect(store.patients().map((p) => p.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('leaves the counts unchanged when a save fails', () => {
    store.create(INPUT).subscribe({ error: () => undefined });
    http.expectOne(URL).flush({ message: 'Validation failed' }, { status: 400, statusText: 'Bad Request' });

    expect(store.summary()).toEqual({ Pending: 2, Checked: 1, Failed: 1 });
  });
});
