import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const PRODUCT_NAME = 'Patient Intake';

/** Sets "<Page> | Patient Intake" as the document title and exposes the page name to the top bar. */
@Injectable({ providedIn: 'root' })
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  readonly pageTitle = signal('');

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot) ?? '';
    this.pageTitle.set(page);
    this.title.setTitle(page ? `${page} | ${PRODUCT_NAME}` : PRODUCT_NAME);
  }
}
