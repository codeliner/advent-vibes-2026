import { describe, it, expect } from 'vitest';
import { toKebab } from './kebab.js';

describe('toKebab', () => {
  it('splits single-letter words', () => {
    expect(toKebab('WhoHasASpot')).toBe('who-has-a-spot');
  });
  it('handles plain PascalCase and acronyms', () => {
    expect(toKebab('AddTodo')).toBe('add-todo');
    expect(toKebab('JSONParser')).toBe('json-parser');
    expect(toKebab('Crm.CreateUser')).toBe('crm-create-user');
  });
});
