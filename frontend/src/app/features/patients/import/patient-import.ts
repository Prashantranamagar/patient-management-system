import { JsonPipe } from '@angular/common';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ApiError } from '../../../core/api/api-error';
import { UpsertBatchResult } from '../../../core/models/patient';
import { PatientStore } from '../../../core/state/patient.store';
import { ToastService } from '../../../core/ui/toast.service';
import { parseImportText } from '../../../core/util/csv';
import { StatusBadge } from '../shared/status-badge';

const EXAMPLE_CSV = `id,name,age,notes,check_datetime,blood_group
,Jane Doe,42,Urgent follow-up,2026-11-10T09:30:00,AB+
,Old Timer,150,,2026-11-10T09:30:00,O-
,Bad Age,abc,,2026-11-10T09:30:00,
999999,Ghost,30,,2026-11-10T09:30:00,A+`;

@Component({
  selector: 'app-patient-import',
  imports: [ReactiveFormsModule, RouterLink, StatusBadge, JsonPipe],
  templateUrl: './patient-import.html',
  styleUrl: './patient-import.scss',
})
export class PatientImport implements OnDestroy {
  private readonly store = inject(PatientStore);
  private readonly toasts = inject(ToastService);

  protected readonly text = new FormControl('', { nonNullable: true });
  protected readonly parseError = signal<string | null>(null);
  protected readonly apiError = signal<ApiError | null>(null);
  protected readonly importing = signal(false);
  protected readonly result = signal<UpsertBatchResult | null>(null);
  protected readonly dragging = signal(false);

  private subscription?: Subscription;

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  protected loadExample(): void {
    this.text.setValue(EXAMPLE_CSV);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file) {
      this.text.setValue(await file.text());
    }
  }

  protected async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.text.setValue(await file.text());
    }
    input.value = '';
  }

  protected import(): void {
    this.parseError.set(null);
    this.apiError.set(null);
    this.result.set(null);

    const parsed = parseImportText(this.text.value);
    if (!parsed.ok) {
      this.parseError.set(parsed.error);
      return;
    }
    this.importing.set(true);
    this.subscription = this.store.importBatch(parsed.items).subscribe({
      next: (result) => {
        this.importing.set(false);
        this.result.set(result);
        this.toasts.show(
          `Import done: ${result.success.length} saved, ${result.failed.length} failed`,
          result.failed.length ? 'warning' : 'success',
        );
      },
      error: (error: ApiError) => {
        this.importing.set(false);
        this.apiError.set(error);
      },
    });
  }
}
