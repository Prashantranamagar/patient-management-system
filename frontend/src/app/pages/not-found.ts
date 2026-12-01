import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="panel state" data-testid="not-found">
      <i class="bi bi-signpost-split state-icon" aria-hidden="true"></i>
      <h1 class="state-title">{{ heading() }}</h1>
      <p class="state-text">{{ detail() }}</p>
      <a class="btn btn-primary" routerLink="/patients">Go to patients</a>
    </div>
  `,
  styles: `.panel.state { max-width: 32rem; margin-top: 2rem; }`,
})
export class NotFound {
  readonly heading = input('Page not found');
  readonly detail = input('This page does not exist. Check the address, or go back to the patient list.');
}
