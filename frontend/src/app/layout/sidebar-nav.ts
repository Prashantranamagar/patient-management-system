import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgbActiveOffcanvas } from '@ng-bootstrap/ng-bootstrap';

import { environment } from '../../environments/environment';
import { PRODUCT_NAME } from './page-title.strategy';

interface NavItem {
  label: string;
  icon: string;
  link: string;
  exact: boolean;
}

/** Primary navigation. Rendered in the fixed desktop sidebar and in the mobile off-canvas panel. */
@Component({
  selector: 'app-sidebar-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <div class="sidebar">
      <a class="brand" routerLink="/patients" (click)="close()">
        <span class="brand-mark" aria-hidden="true"><i class="bi bi-heart-pulse"></i></span>
        <span class="brand-name">{{ productName }}</span>
      </a>

      <nav class="nav-list" aria-label="Main">
        @for (item of items; track item.link) {
          <a
            class="nav-item"
            [routerLink]="item.link"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            [routerLinkActiveOptions]="{ exact: item.exact }"
            (click)="close()"
          >
            <i class="bi" [class]="item.icon" aria-hidden="true"></i>
            {{ item.label }}
          </a>
        }
      </nav>

      <div class="sidebar-footer">
        <i class="bi bi-hdd-network" aria-hidden="true"></i>
        <span class="text-truncate" [title]="apiHost">API {{ apiHost }}</span>
      </div>
    </div>
  `,
  styles: `
    .sidebar {
      display: flex;
      flex-direction: column;
      height: 100%;
      padding: 1.25rem 0.875rem;
      background: var(--app-sidebar);
      color: var(--app-sidebar-text);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0 0.5rem 1.5rem;
      color: #fff;
      text-decoration: none;
    }
    .brand-mark {
      display: grid;
      place-items: center;
      width: 2.1rem;
      height: 2.1rem;
      border-radius: 0.6rem;
      background: #0d7c86;
      font-size: 1.1rem;
    }
    .brand-name {
      font-weight: 600;
      font-size: 1.05rem;
      letter-spacing: -0.01em;
    }
    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .nav-item {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      padding: 0.55rem 0.75rem;
      border-radius: 0.5rem;
      color: var(--app-sidebar-text);
      text-decoration: none;
      font-weight: 500;
      transition: background-color 0.15s, color 0.15s;
    }
    .nav-item:hover {
      background: var(--app-sidebar-active);
      color: #fff;
    }
    .nav-item.active {
      background: var(--app-sidebar-active);
      color: #fff;
      box-shadow: inset 3px 0 0 #3fc1cb;
    }
    .nav-item .bi {
      font-size: 1.05rem;
    }
    .sidebar-footer {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      padding: 0.75rem 0.5rem 0;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 0.8125rem;
      opacity: 0.75;
    }
  `,
})
export class SidebarNav {
  private readonly offcanvas = inject(NgbActiveOffcanvas, { optional: true });

  protected readonly productName = PRODUCT_NAME;
  protected readonly apiHost = new URL(environment.apiBaseUrl).host;
  protected readonly items: NavItem[] = [
    { label: 'Patients', icon: 'bi-people', link: '/patients', exact: true },
    { label: 'New patient', icon: 'bi-person-plus', link: '/patients/new', exact: true },
    { label: 'Batch import', icon: 'bi-upload', link: '/patients/import', exact: true },
  ];

  protected close(): void {
    this.offcanvas?.close();
  }
}
