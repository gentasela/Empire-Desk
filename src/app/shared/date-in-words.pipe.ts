import { Pipe, PipeTransform } from '@angular/core';
import { Language } from '../logic/language';
import { formatDateLong } from '../logic/membership';

// {{ date | dateInWords: language() }} → "Thursday, 10 June 2027" (empty text for no date).
// Used under every date field. A pure pipe: Angular only recalculates it when the date
// or the language changes. The rule itself is formatDateLong in logic/membership.ts.
@Pipe({ name: 'dateInWords' })
export class DateInWordsPipe implements PipeTransform {
  transform(isoDate: string | null | undefined, language: Language): string {
    return isoDate ? (formatDateLong(isoDate, language) ?? '') : '';
  }
}
