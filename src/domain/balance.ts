import type { Expense, Kopiykas, Member, MemberId } from './trip';

export interface Transfer {
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Kopiykas;
}

/** Splits an amount into equal parts. The kopiykas that do not divide go to the first people, one each. */
export function splitEqually(amount: Kopiykas, people: number): Kopiykas[] {
  if (people <= 0) throw new RangeError('Nobody to split between');
  const base = Math.floor(amount / people);
  const remainder = amount - base * people;
  return Array.from({ length: people }, (_, index) => base + (index < remainder ? 1 : 0));
}

/** Positive: the others owe this person. Negative: this person owes. All balances add up to zero. */
export function calculateBalances(members: readonly Member[], expenses: readonly Expense[]): Map<MemberId, Kopiykas> {
  const balances = new Map(members.map(({ id }) => [id, 0]));
  const add = (id: MemberId, amount: Kopiykas) => balances.set(id, (balances.get(id) ?? 0) + amount);
  for (const { amount, paidBy, sharedBy } of expenses) {
    add(paidBy, amount);
    // A fixed order makes the split the same on every device.
    const people = [...sharedBy].sort();
    splitEqually(amount, people.length).forEach((part, index) => add(people[index]!, -part));
  }
  return balances;
}

/**
 * Pays everything back in at most (people - 1) transfers: the largest debt goes to the largest credit.
 * Finding the true minimum is NP-hard, so a group may now and then get a transfer more than it needs.
 */
export function settleUp(balances: ReadonlyMap<MemberId, Kopiykas>): Transfer[] {
  const byAmount = (a: [MemberId, Kopiykas], b: [MemberId, Kopiykas]) => b[1] - a[1] || a[0].localeCompare(b[0]);
  const creditors = [...balances].filter(([, amount]) => amount > 0).sort(byAmount);
  const debtors = [...balances].filter(([, amount]) => amount < 0).map(([id, amount]): [MemberId, Kopiykas] => [id, -amount]).sort(byAmount);
  const transfers: Transfer[] = [];
  while (creditors[0] && debtors[0]) {
    const [creditor] = creditors;
    const [debtor] = debtors;
    const amount = Math.min(creditor[1], debtor[1]);
    transfers.push({ from: debtor[0], to: creditor[0], amount });
    creditor[1] -= amount;
    debtor[1] -= amount;
    if (creditor[1] === 0) creditors.shift();
    if (debtor[1] === 0) debtors.shift();
    creditors.sort(byAmount);
    debtors.sort(byAmount);
  }
  return transfers;
}
