type Practitioner = {
  name: string;
  firm: string;
  location: string;
  specializations: string[];
  services?: { name: string }[];
  languages?: string[];
};

export function matchesPractitioner(ca: Practitioner, query: string) {
  const words = query.trim().toLocaleLowerCase().split(/[\s,]+/);
  const searchable = [ca.name, ca.firm, ca.location, ...ca.specializations,
    ...(ca.languages || []), ...(ca.services || []).map(service => service.name)]
    .join(' ').toLocaleLowerCase();
  return words.every(word => !word || word === 'ca' || searchable.includes(word));
}
