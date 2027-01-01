import { describe, expect, it } from 'vitest';
import { calculateBalances, settleUp, splitEqually } from './balance';
import { formatMoney, parseMoney } from './money';
import { type Expense, type Member, validateExpense } from './trip';

const members: Member[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
const expense = (amount: number, paidBy: string, sharedBy: string): Expense => ({
  id: `${paidBy}${amount}`, title: 'Food', amount, paidBy, sharedBy: [...sharedBy], addedBy: paidBy,
});
const sum = (values: Iterable<number>) => [...values].reduce((total, value) => total + value, 0);

describe('splitEqually', () => {
  it.each([[100, 3, [34, 33, 33]], [1, 3, [1, 0, 0]], [90, 3, [30, 30, 30]]])('splits %i between %i', (amount, people, parts) => {
    expect(splitEqually(amount, people)).toEqual(parts);
  });
});

describe('balances', () => {
  it('counts what each person paid and used', () => {
    const balances = calculateBalances(members, [expense(900, 'a', 'abc'), expense(200, 'b', 'bd')]);
    expect(Object.fromEntries(balances)).toEqual({ a: 600, b: -200, c: -300, d: -100 });
  });

  it('does not depend on the order in which people were chosen', () => {
    expect(calculateBalances(members, [expense(100, 'a', 'cba')])).toEqual(calculateBalances(members, [expense(100, 'a', 'abc')]));
  });

  it('always adds up to zero and is settled by fewer transfers than people', () => {
    let seed = 7;
    const random = (limit: number) => (seed = (seed * 48_271) % 2_147_483_647) % limit;
    for (let round = 0; round < 300; round += 1) {
      const expenses = Array.from({ length: 1 + random(9) }, () =>
        expense(1 + random(99_999), 'abcd'[random(4)]!, ['a', 'ab', 'bcd', 'abcd', 'ad'][random(5)]!),
      );
      const balances = calculateBalances(members, expenses);
      expect(sum(balances.values())).toBe(0);
      const transfers = settleUp(balances);
      expect(transfers.length).toBeLessThan(members.length);
      for (const { from, to, amount } of transfers) {
        expect(amount).toBeGreaterThan(0);
        balances.set(from, balances.get(from)! + amount);
        balances.set(to, balances.get(to)! - amount);
      }
      expect([...balances.values()].every((value) => value === 0)).toBe(true);
    }
  });
});

describe('money', () => {
  it.each([['1 250,50', 125_050], ['0.5', 50], ['19.99', 1_999], ['7', 700]])('reads %s', (text, amount) => expect(parseMoney(text)).toBe(amount));
  it.each(['', '-5', '1.234', '1e3', 'abc', '99999999'])('refuses "%s"', (text) => expect(parseMoney(text)).toBeNull());
  it.each([[125_050, '1 250.50 ₴'], [-700, '−7 ₴'], [5, '0.05 ₴'], [123_456_700, '1 234 567 ₴']])('formats %i', (amount, text) => expect(formatMoney(amount)).toBe(text));
});

describe('validateExpense', () => {
  const valid = { title: ' Tent ', amount: 100, paidBy: 'a', sharedBy: ['a', 'b', 'b'] };
  it('trims the title and removes repeated people', () => {
    expect(validateExpense(valid, members)).toEqual({ title: 'Tent', amount: 100, paidBy: 'a', sharedBy: ['a', 'b'] });
  });
  it.each([{ title: ' ' }, { amount: 0 }, { amount: 1.5 }, { sharedBy: [] }, { paidBy: 'x' }, { sharedBy: ['a', 'x'] }])('refuses %j', (change) => {
    expect(() => validateExpense({ ...valid, ...change }, members)).toThrow();
  });
});
