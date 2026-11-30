import { csvToRecords, parseCsvRows, parseImportText } from './csv';

describe('parseCsvRows', () => {
  it('handles quoted commas, escaped quotes, CRLF and newlines inside quotes', () => {
    const text = 'a,b,c\r\n"x, y","say ""hi""","line one\nline two"\r\n';
    expect(parseCsvRows(text)).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line one\nline two'],
    ]);
  });

  it('skips blank lines', () => {
    expect(parseCsvRows('a,b\n\n1,2\n   \n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('csvToRecords', () => {
  it('keys rows by header, turns whole-number id/age into numbers and empties into null', () => {
    const text = 'id,name,age,notes,check_datetime,blood_group\n7,Jane,42,,2026-11-10T09:30:00,AB+\n,Bob,abc,urgent,2026-11-10T09:30:00,';
    expect(csvToRecords(text)).toEqual([
      { id: 7, name: 'Jane', age: 42, notes: null, check_datetime: '2026-11-10T09:30:00', blood_group: 'AB+' },
      // Empty id is omitted (create); non-numeric age stays a string for the server to reject.
      { name: 'Bob', age: 'abc', notes: 'urgent', check_datetime: '2026-11-10T09:30:00', blood_group: null },
    ]);
  });

  it('keeps decimals as strings so the server rejects them as non-integers', () => {
    expect(csvToRecords('name,age\nJane,42.5')).toEqual([{ name: 'Jane', age: '42.5' }]);
  });
});

describe('parseImportText', () => {
  it('accepts a JSON array as-is', () => {
    expect(parseImportText('[{"name": "Jane", "age": "abc"}]')).toEqual({
      ok: true,
      format: 'json',
      items: [{ name: 'Jane', age: 'abc' }],
    });
  });

  it('rejects JSON that is not an array', () => {
    expect(parseImportText('{"name": "Jane"}')).toEqual({ ok: false, error: 'JSON must be an array of patients.' });
  });

  it('rejects malformed JSON', () => {
    expect(parseImportText('[{"name":')).toMatchObject({ ok: false });
  });

  it('accepts CSV with a name column', () => {
    expect(parseImportText('name,age\nJane,4')).toEqual({ ok: true, format: 'csv', items: [{ name: 'Jane', age: 4 }] });
  });

  it('rejects CSV without a header row', () => {
    expect(parseImportText('Jane,42')).toMatchObject({ ok: false });
  });

  it('rejects empty input', () => {
    expect(parseImportText('   ')).toMatchObject({ ok: false });
  });
});
