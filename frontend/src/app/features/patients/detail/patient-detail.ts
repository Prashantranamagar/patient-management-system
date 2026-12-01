import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BehaviorSubject, Subscription, catchError, combineLatest, map, of, switchMap, tap } from 'rxjs';

import { ApiError } from '../../../core/api/api-error';
import { PatientService } from '../../../core/api/patient.service';
import { Patient } from '../../../core/models/patient';
import { ListQueryMemory } from '../../../core/state/list-query-memory';
import { NotFound } from '../../../pages/not-found';
import { LocalDatetimePipe } from '../shared/local-datetime.pipe';
import { PatientActions } from '../shared/patient-actions';
import { PatientAvatar } from '../shared/patient-avatar';
import { StatusBadge } from '../shared/status-badge';

@Component({
  selector: 'app-patient-detail',
  imports: [RouterLink, StatusBadge, PatientAvatar, LocalDatetimePipe, NotFound],
  templateUrl: './patient-detail.html',
  styleUrl: './patient-detail.scss',
})
export class PatientDetail implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PatientService);
  private readonly actions = inject(PatientActions);
  protected readonly memory = inject(ListQueryMemory);

  protected readonly loading = signal(true);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly notFound = signal(false);
  protected readonly error = signal<ApiError | null>(null);

  private readonly retry$ = new BehaviorSubject<void>(undefined);
  private subscription?: Subscription;

  ngOnInit(): void {
    this.subscription = combineLatest([this.route.paramMap, this.retry$])
      .pipe(
        map(([params]) => Number(params.get('id'))),
        tap(() => {
          this.loading.set(true);
          this.error.set(null);
          this.notFound.set(false);
        }),
        switchMap((id) => {
          if (!Number.isInteger(id) || id < 1) {
            return of<Patient | null>(null).pipe(tap(() => this.notFound.set(true)));
          }
          return this.api.get(id).pipe(
            catchError((error: ApiError) => {
              if (error.status === 404) {
                this.notFound.set(true);
              } else {
                this.error.set(error);
              }
              return of(null);
            }),
          );
        }),
      )
      .subscribe((patient) => {
        this.patient.set(patient);
        this.loading.set(false);
      });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected delete(patient: Patient): void {
    this.actions.confirmAndDelete(patient).subscribe(() => {
      void this.router.navigate(['/patients'], { queryParams: this.memory.lastParams() });
    });
  }
}
