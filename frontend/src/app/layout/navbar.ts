import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NgbCollapse } from '@ng-bootstrap/ng-bootstrap';

import { StatusSummary } from './status-summary';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, NgbCollapse, StatusSummary],
  template: `
    <nav class="navbar navbar-expand-md bg-body border-bottom shadow-sm">
      <div class="container">
        <a class="navbar-brand fw-semibold" routerLink="/patients">Patient Dashboard</a>
        <div class="order-md-last ms-auto me-2 me-md-0">
          <app-status-summary />
        </div>
        <button
          class="navbar-toggler"
          type="button"
          aria-controls="main-nav"
          [attr.aria-expanded]="!collapsed()"
          aria-label="Toggle navigation"
          (click)="collapsed.set(!collapsed())"
        >
          <span class="navbar-toggler-icon"></span>
        </button>
        <div id="main-nav" class="navbar-collapse" [ngbCollapse]="collapsed()">
          <ul class="navbar-nav me-auto">
            <li class="nav-item">
              <a class="nav-link" routerLink="/patients" routerLinkActive="active"
                 [routerLinkActiveOptions]="{ exact: true }" (click)="collapsed.set(true)">Patients</a>
            </li>
            <li class="nav-item">
              <a class="nav-link" routerLink="/patients/new" routerLinkActive="active" (click)="collapsed.set(true)">New patient</a>
            </li>
            <li class="nav-item">
              <a class="nav-link" routerLink="/patients/import" routerLinkActive="active" (click)="collapsed.set(true)">Batch import</a>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  `,
})
export class Navbar {
  protected readonly collapsed = signal(true);
}
