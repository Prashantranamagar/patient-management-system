import { Component, inject } from '@angular/core';
import { NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap';

import { PageTitleStrategy } from './page-title.strategy';
import { SidebarNav } from './sidebar-nav';
import { StatusSummary } from './status-summary';
import { ThemeService } from './theme.service';

/** Top navigation bar: page name, live status summary, theme switch, mobile menu. */
@Component({
  selector: 'app-topbar',
  imports: [StatusSummary],
  template: `
    <header class="topbar">
      <button type="button" class="btn btn-icon btn-outline-secondary d-lg-none" aria-label="Open navigation" (click)="openMenu()">
        <i class="bi bi-list" aria-hidden="true"></i>
      </button>
      <span class="page-name text-truncate">{{ titles.pageTitle() }}</span>
      <div class="ms-auto d-flex align-items-center gap-2">
        <app-status-summary />
        <button
          type="button"
          class="btn btn-icon btn-outline-secondary"
          [attr.aria-label]="theme.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
          [title]="theme.theme() === 'dark' ? 'Light theme' : 'Dark theme'"
          (click)="theme.toggle()"
          data-testid="theme-toggle"
        >
          <i class="bi" [class]="theme.theme() === 'dark' ? 'bi-sun' : 'bi-moon-stars'" aria-hidden="true"></i>
        </button>
      </div>
    </header>
  `,
  styles: `
    .topbar {
      position: sticky;
      top: 0;
      z-index: 1020;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      height: 3.75rem;
      padding: 0 1.5rem;
      background: color-mix(in srgb, var(--app-surface) 92%, transparent);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--app-line);
    }
    .page-name {
      font-weight: 500;
      color: var(--bs-secondary-color);
    }
    .btn-outline-secondary {
      --bs-btn-border-color: var(--app-line);
      --bs-btn-color: var(--bs-body-color);
      --bs-btn-hover-bg: var(--app-surface-muted);
      --bs-btn-hover-color: var(--bs-body-color);
      --bs-btn-hover-border-color: var(--app-line);
    }
    @media (max-width: 575.98px) {
      .topbar { padding: 0 0.75rem; gap: 0.5rem; }
      .page-name { display: none; }
    }
  `,
})
export class Topbar {
  private readonly offcanvas = inject(NgbOffcanvas);
  protected readonly titles = inject(PageTitleStrategy);
  protected readonly theme = inject(ThemeService);

  protected openMenu(): void {
    this.offcanvas.open(SidebarNav, { panelClass: 'app-offcanvas', ariaLabelledBy: 'Navigation' });
  }
}
