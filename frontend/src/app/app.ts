import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { PatientStore } from './core/state/patient.store';
import { ToastContainer } from './core/ui/toast-container';
import { Navbar } from './layout/navbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, ToastContainer],
  template: `
    <app-navbar />
    <main class="container py-4">
      <router-outlet />
    </main>
    <app-toast-container />
  `,
})
export class App implements OnInit {
  private readonly store = inject(PatientStore);

  ngOnInit(): void {
    // Load every patient once; the status summary is derived from this list.
    this.store.load();
  }
}
