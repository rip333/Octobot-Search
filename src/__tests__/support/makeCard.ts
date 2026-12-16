import { Card } from '@/models/Card';

export const makeCard = (overrides: Partial<Card> & { Id: string }): Card => ({
  Deleted: false,
  Official: true,
  Classification: 'Justice',
  Cost: '1',
  Name: `Card ${overrides.Id}`,
  Printings: [],
  Subname: '',
  Traits: [],
  Type: 'Event',
  Unique: false,
  ImageUrl: '',
  ...overrides,
});
