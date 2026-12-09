import { describe, expect, it } from 'vitest';
import { firstAnswer, metaLeadFields } from './graph';

describe('Meta Instant Form fields', () => {
  it('preserves custom and multi-select answers while skipping invalid entries', () => {
    const fields = metaLeadFields({ id: '123', field_data: [
      { name: 'full_name', values: ['Ada Lovelace'] },
      { name: 'treatments', values: ['Facial', 'Laser'] },
      { name: 'broken', values: [3] as unknown as string[] },
    ] });
    expect(fields).toEqual([
      { name: 'full_name', values: ['Ada Lovelace'] },
      { name: 'treatments', values: ['Facial', 'Laser'] },
      { name: 'broken', values: [] },
    ]);
    expect(firstAnswer(fields, 'phone_number', 'full_name')).toBe('Ada Lovelace');
  });
});
