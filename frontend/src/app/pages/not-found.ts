import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <div class="text-center py-5" data-testid="not-found">
      <h1 class="display-6">{{ heading() }}</h1>
      <p class="text-body-secondary">{{ detail() }}</p>
      <a class="btn btn-primary" routerLink="/patients">Go to patient list</a>
    </div>
  `,
})
export class NotFound {
  readonly heading = input('Page not found');
  readonly detail = input('The page you asked for does not exist.');
}
