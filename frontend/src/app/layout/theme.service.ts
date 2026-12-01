import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'theme';

/** Light/dark mode on Bootstrap's data-bs-theme. public/theme-init.js applies it before boot. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  readonly theme = signal<Theme>(this.root.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light');

  toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    this.root.setAttribute('data-bs-theme', next);
    localStorage.setItem(STORAGE_KEY, next);
  }
}
