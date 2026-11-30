import { Injectable, signal } from '@angular/core';
import { Params } from '@angular/router';

/** Remembers the list page's last query params so "Back to list" restores search and page. */
@Injectable({ providedIn: 'root' })
export class ListQueryMemory {
  private readonly params = signal<Params>({});
  readonly lastParams = this.params.asReadonly();

  remember(params: Params): void {
    this.params.set(params);
  }
}
