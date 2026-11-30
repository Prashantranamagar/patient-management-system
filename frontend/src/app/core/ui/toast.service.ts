import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'danger' | 'warning' | 'info';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly toastsState = signal<readonly Toast[]>([]);
  readonly toasts = this.toastsState.asReadonly();

  show(text: string, kind: ToastKind = 'success'): void {
    const toast: Toast = { id: this.nextId++, text, kind };
    this.toastsState.update((toasts) => [...toasts, toast]);
  }

  dismiss(id: number): void {
    this.toastsState.update((toasts) => toasts.filter((toast) => toast.id !== id));
  }
}
