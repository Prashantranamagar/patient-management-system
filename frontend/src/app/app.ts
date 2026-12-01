import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { PatientStore } from './core/state/patient.store';
import { ToastContainer } from './core/ui/toast-container';
import { SidebarNav } from './layout/sidebar-nav';
import { Topbar } from './layout/topbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SidebarNav, Topbar, ToastContainer],
  template: `
    <a class="visually-hidden-focusable skip-link" href="#main">Skip to content</a>
    <div class="shell">
      <aside class="shell-sidebar d-none d-lg-block">
        <app-sidebar-nav />
      </aside>
      <div class="shell-main">
        <app-topbar />
        <main id="main" class="shell-content" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>
    <app-toast-container />
  `,
  styles: `
    .shell {
      display: flex;
      min-height: 100vh;
    }
    .shell-sidebar {
      position: sticky;
      top: 0;
      flex: 0 0 15.5rem;
      height: 100vh;
    }
    .shell-main {
      flex: 1 1 auto;
      min-width: 0;
    }
    .shell-content {
      max-width: 82rem;
      margin: 0 auto;
      padding: 2rem 1.5rem 3rem;
    }
    .shell-content:focus {
      outline: none;
    }
    .skip-link {
      position: absolute;
      z-index: 2000;
      top: 0.5rem;
      left: 0.5rem;
      padding: 0.5rem 0.75rem;
      background: var(--app-surface);
      border-radius: 0.5rem;
    }
    @media (max-width: 575.98px) {
      .shell-content { padding: 1.25rem 0.875rem 2.5rem; }
    }
  `,
})
export class App implements OnInit {
  private readonly store = inject(PatientStore);

  ngOnInit(): void {
    // Load every patient once; the status summary is derived from this list.
    this.store.load();
  }
}
