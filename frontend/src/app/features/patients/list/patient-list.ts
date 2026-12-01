import { Component, Injector, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import {
  BehaviorSubject,
  Subscription,
  catchError,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';

import { ApiError } from '../../../core/api/api-error';
import { PatientService } from '../../../core/api/patient.service';
import { Patient, PatientPage } from '../../../core/models/patient';
import { ListQueryMemory } from '../../../core/state/list-query-memory';
import { PatientStore } from '../../../core/state/patient.store';
import { LocalDatetimePipe } from '../shared/local-datetime.pipe';
import { PatientActions } from '../shared/patient-actions';
import { PatientAvatar } from '../shared/patient-avatar';
import { StatusBadge } from '../shared/status-badge';
import { StatusMix } from './status-mix';

export const PAGE_SIZE = 5;
const LAYOUT_KEY = 'patients.layout';
type Layout = 'table' | 'cards';

interface ListQuery {
  search: string;
  page: number;
}

function readLayout(): Layout {
  return localStorage.getItem(LAYOUT_KEY) === 'cards' ? 'cards' : 'table';
}

function toPage(raw: string | null): number {
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

@Component({
  selector: 'app-patient-list',
  imports: [ReactiveFormsModule, RouterLink, NgbPagination, StatusBadge, PatientAvatar, StatusMix, LocalDatetimePipe],
  templateUrl: './patient-list.html',
  styleUrl: './patient-list.scss',
})
export class PatientList implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PatientService);
  private readonly store = inject(PatientStore);
  private readonly memory = inject(ListQueryMemory);
  private readonly actions = inject(PatientActions);
  private readonly injector = inject(Injector);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly searchControl = new FormControl('', { nonNullable: true });
  protected readonly layout = signal<Layout>(readLayout());
  protected readonly loading = signal(true);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly result = signal<PatientPage | null>(null);
  protected readonly query = signal<ListQuery>({ search: '', page: 1 });
  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);
  protected readonly range = computed(() => {
    const page = this.result();
    if (!page || page.items.length === 0) {
      return null;
    }
    const first = (page.page - 1) * PAGE_SIZE + 1;
    return { first, last: first + page.items.length - 1, total: page.total };
  });

  private readonly retry$ = new BehaviorSubject<void>(undefined);
  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    const query$ = this.route.queryParamMap.pipe(
      map((params): ListQuery => ({ search: params.get('search') ?? '', page: toPage(params.get('page')) })),
      tap((query) => {
        this.query.set(query);
        this.memory.remember(this.toQueryParams(query));
        if (this.searchControl.value !== query.search) {
          this.searchControl.setValue(query.search, { emitEvent: false });
        }
      }),
    );

    // Re-fetch on URL change, on retry, and whenever the store reports a change to any patient.
    const storeVersion$ = toObservable(this.store.version, { injector: this.injector });
    this.subscriptions.add(
      combineLatest([query$, storeVersion$, this.retry$])
        .pipe(switchMap(([query]) => this.fetch(query)))
        .subscribe(),
    );

    this.subscriptions.add(
      this.searchControl.valueChanges
        .pipe(debounceTime(300), map((value) => value.trim()), distinctUntilChanged())
        .subscribe((search) => this.navigate({ search, page: 1 }, true)),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected goToPage(page: number): void {
    if (page !== this.query().page) {
      this.navigate({ ...this.query(), page }, false);
    }
  }

  protected setLayout(layout: Layout): void {
    this.layout.set(layout);
    localStorage.setItem(LAYOUT_KEY, layout);
  }

  protected openPatient(patient: Patient): void {
    void this.router.navigate(['/patients', patient.id]);
  }

  protected clearSearch(): void {
    this.searchControl.setValue('');
  }

  protected deletePatient(patient: Patient, event: Event): void {
    event.stopPropagation();
    // The store bumps its version on success, which re-fetches this page.
    this.actions.confirmAndDelete(patient).subscribe();
  }

  private fetch(query: ListQuery) {
    this.loading.set(true);
    this.error.set(null);
    return this.api.listPage({ search: query.search, page: query.page, perPage: PAGE_SIZE }).pipe(
      tap((page) => {
        const lastPage = Math.max(1, Math.ceil(page.total / PAGE_SIZE));
        if (query.page > lastPage) {
          // Stale link or the last item on this page was deleted: show the last real page.
          this.navigate({ ...query, page: lastPage }, true);
          return;
        }
        this.result.set(page);
        this.loading.set(false);
      }),
      catchError((error: ApiError) => {
        this.error.set(error);
        this.loading.set(false);
        return of(null);
      }),
    );
  }

  private toQueryParams(query: ListQuery): { search: string | null; page: number | null } {
    return { search: query.search || null, page: query.page > 1 ? query.page : null };
  }

  private navigate(query: ListQuery, replaceUrl: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: this.toQueryParams(query),
      replaceUrl,
    });
  }
}
