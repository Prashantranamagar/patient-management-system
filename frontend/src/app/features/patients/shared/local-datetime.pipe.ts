import { formatDate } from '@angular/common';
import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';

import { parseApiDate } from '../../../core/util/datetime';

/** API datetime (naive UTC) -> readable local time, e.g. "Nov 10, 2026, 10:30:00 AM". */
@Pipe({ name: 'localDatetime' })
export class LocalDatetimePipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: string | null | undefined, format = 'medium'): string {
    return value ? formatDate(parseApiDate(value), format, this.locale) : '';
  }
}
