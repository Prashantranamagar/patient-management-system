import { Component, computed, input } from '@angular/core';

const TINTS = 6;

/** Initials badge; the tint is derived from the patient id so it stays stable. */
@Component({
  selector: 'app-patient-avatar',
  template: `<span class="avatar" [class]="cssClass()" aria-hidden="true">{{ initials() }}</span>`,
  styles: `
    .avatar {
      display: inline-grid;
      place-items: center;
      flex: 0 0 auto;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 50%;
      font-size: 0.8125rem;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .avatar.lg { width: 3.5rem; height: 3.5rem; font-size: 1.15rem; }
    .tint-0 { background: #d9eef0; color: #0b5e66; }
    .tint-1 { background: #e3e8f7; color: #34488f; }
    .tint-2 { background: #f3e6f1; color: #7d3471; }
    .tint-3 { background: #e5f2e2; color: #2f6a2a; }
    .tint-4 { background: #f7ebdc; color: #8a4d0f; }
    .tint-5 { background: #e9e6f5; color: #54409a; }
    :host-context([data-bs-theme='dark']) .avatar { filter: saturate(0.9) brightness(0.92); }
  `,
})
export class PatientAvatar {
  readonly name = input.required<string>();
  readonly id = input.required<number>();
  readonly size = input<'md' | 'lg'>('md');

  protected readonly initials = computed(() => {
    const words = this.name().trim().split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '?').slice(0, 2);
    return letters.toUpperCase();
  });

  protected readonly cssClass = computed(
    () => `avatar tint-${Math.abs(this.id()) % TINTS}${this.size() === 'lg' ? ' lg' : ''}`,
  );
}
