// Mirrors the API contract (Part A). Field names stay snake_case, exactly as the API sends them.

export const PATIENT_STATUSES = ['Pending', 'Checked', 'Failed'] as const;
export type PatientStatus = (typeof PATIENT_STATUSES)[number];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export interface Patient {
  id: number;
  name: string;
  age: number;
  notes: string | null;
  check_datetime: string; // ISO 8601, naive UTC
  blood_group: BloodGroup | null;
  status: PatientStatus; // computed by the server, read-only in the UI
  created_at: string;
  updated_at: string;
}

// What the UI sends on create/update: no id, status or timestamps.
export type PatientInput = Pick<Patient, 'name' | 'age' | 'notes' | 'check_datetime' | 'blood_group'>;

export interface UpsertBatchResult {
  success: Patient[];
  failed: { item: Partial<PatientInput> & { id?: number }; reason: string }[];
}

// Optional API extension: GET /patients?search=&page=&per_page=
export interface PatientQuery {
  search: string;
  page: number;
  perPage: number;
}

export interface PatientPage {
  items: Patient[];
  total: number;
  page: number;
  per_page: number;
}

export type StatusSummary = Record<PatientStatus, number>;
