import { matchesPractitioner } from '@/lib/directory';

const practice = {
  name: 'Anita Shah', firm: 'Green Ledger', location:'Pune, Maharashtra',
  specializations:['Tax audit'], languages:['Marathi'], services:[{name:'GST reconciliation'}],
};

test.each(['CA Shah','CA Pune GST','GREEN, audit','Marathi Maharashtra','', 'Shah ledger'])(
  'matches directory search %s against the published practice', query => {
    expect(matchesPractitioner(practice, query)).toBe(true);
  }
);

test('requires all search terms to belong to the same practice', () => {
  expect(matchesPractitioner(practice,'GST Delhi')).toBe(false);
  expect(matchesPractitioner({...practice, services:[]},'Pune GST')).toBe(false);
});
