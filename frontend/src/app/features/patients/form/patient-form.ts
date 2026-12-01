import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ApiError } from '../../../core/api/api-error';
import { PatientService } from '../../../core/api/patient.service';
import { BLOOD_GROUPS, BloodGroup, Patient, PatientInput } from '../../../core/models/patient';
import { PatientStore } from '../../../core/state/patient.store';
import { ToastService } from '../../../core/ui/toast.service';
import { datetimeLocalToUtcIso, toDatetimeLocalValue } from '../../../core/util/datetime';
import { NotFound } from '../../../pages/not-found';

/** Type check only (the API requires an integer). Range is the server's status rules' job. */
function integerValidator(control: AbstractControl<number | null>): ValidationErrors | null {
  const value = control.value;
  return value === null || Number.isInteger(value) ? null : { integer: true };
}

type PatientFormGroup = FormGroup<{
  name: FormControl<string>;
  age: FormControl<number | null>;
  notes: FormControl<string>;
  check_datetime: FormControl<string>;
  blood_group: FormControl<BloodGroup | null>;
}>;

type FieldName = keyof PatientFormGroup['controls'];

@Component({
  selector: 'app-patient-form',
  imports: [ReactiveFormsModule, RouterLink, NotFound],
  templateUrl: './patient-form.html',
  styleUrl: './patient-form.scss',
})
export class PatientForm implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PatientService);
  private readonly store = inject(PatientStore);
  private readonly toasts = inject(ToastService);

  protected readonly bloodGroups = BLOOD_GROUPS;
  protected readonly patientId = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly notFound = signal(false);
  protected readonly loadError = signal<ApiError | null>(null);
  protected readonly saveError = signal<ApiError | null>(null);

  // Client-side validation mirrors only the API's required fields and types. Name has no
  // "required" check: the API accepts "" (it is stored with status Failed).
  protected readonly form: PatientFormGroup = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    age: new FormControl<number | null>(null, [Validators.required, integerValidator]),
    notes: new FormControl('', { nonNullable: true }),
    check_datetime: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    blood_group: new FormControl<BloodGroup | null>(null),
  });

  private subscription?: Subscription;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      return; // create mode
    }
    const patientId = Number(id);
    if (!Number.isInteger(patientId) || patientId < 1) {
      this.notFound.set(true);
      return;
    }
    this.patientId.set(patientId);
    this.loadPatient(patientId);
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  protected loadPatient(id: number): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.subscription?.unsubscribe();
    this.subscription = this.api.get(id).subscribe({
      next: (patient) => {
        this.fillForm(patient);
        this.loading.set(false);
      },
      error: (error: ApiError) => {
        this.loading.set(false);
        if (error.status === 404) {
          this.notFound.set(true);
        } else {
          this.loadError.set(error);
        }
      },
    });
  }

  protected showError(field: FieldName): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }
    const input = this.toInput();
    const id = this.patientId();
    const request$ = id === null ? this.store.create(input) : this.store.update(id, input);

    this.saving.set(true);
    this.saveError.set(null);
    request$.subscribe({
      next: (patient) => {
        this.saving.set(false);
        this.toasts.show(
          `Saved — status: ${patient.status}`,
          patient.status === 'Failed' ? 'warning' : 'success',
        );
        void this.router.navigate(['/patients', patient.id]);
      },
      error: (error: ApiError) => {
        this.saving.set(false);
        this.saveError.set(error);
        this.applyServerErrors(error);
        if (error.status === 404) {
          this.notFound.set(true);
        }
      },
    });
  }

  protected cancelLink(): (string | number)[] {
    const id = this.patientId();
    return id === null ? ['/patients'] : ['/patients', id];
  }

  private fillForm(patient: Patient): void {
    this.form.setValue({
      name: patient.name,
      age: patient.age,
      notes: patient.notes ?? '',
      check_datetime: toDatetimeLocalValue(patient.check_datetime),
      blood_group: patient.blood_group,
    });
  }

  private toInput(): PatientInput {
    const value = this.form.getRawValue();
    return {
      name: value.name,
      age: value.age ?? 0, // guarded by Validators.required
      notes: value.notes === '' ? null : value.notes,
      check_datetime: datetimeLocalToUtcIso(value.check_datetime),
      blood_group: value.blood_group,
    };
  }

  private applyServerErrors(error: ApiError): void {
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (field in this.form.controls) {
        const control = this.form.controls[field as FieldName];
        control.setErrors({ ...control.errors, server: message });
        control.markAsTouched();
      }
    }
  }
}
