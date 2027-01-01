/** Money is a whole number of kopiykas everywhere, so that sums never lose a fraction. */
export type Kopiykas = number;
export type MemberId = string;

export interface Member {
  readonly id: MemberId;
  readonly name: string;
}

export interface NewExpense {
  readonly title: string;
  readonly amount: Kopiykas;
  readonly paidBy: MemberId;
  readonly sharedBy: readonly MemberId[];
}

export interface Expense extends NewExpense {
  readonly id: string;
  readonly addedBy: MemberId;
}

export interface Trip {
  readonly members: readonly Member[];
  /** Newest first. */
  readonly expenses: readonly Expense[];
}

export const MAX_AMOUNT: Kopiykas = 100_000_000;
export const MAX_TITLE_LENGTH = 60;

/** A rule of the trip was broken. The message is written for the person who uses the app. */
export class TripError extends Error {
  override readonly name = 'TripError';
}

export function validateExpense(expense: NewExpense, members: readonly Member[]): NewExpense {
  const title = expense.title.trim();
  const known = new Set(members.map(({ id }) => id));
  const sharedBy = [...new Set(expense.sharedBy)];
  if (title === '' || title.length > MAX_TITLE_LENGTH) throw new TripError('Say what the money was spent on.');
  if (!Number.isSafeInteger(expense.amount) || expense.amount <= 0 || expense.amount > MAX_AMOUNT) {
    throw new TripError('Enter an amount above zero.');
  }
  if (sharedBy.length === 0) throw new TripError('Choose who shares this expense.');
  if (!known.has(expense.paidBy) || sharedBy.some((id) => !known.has(id))) throw new TripError('This person is not in the trip.');
  return { title, amount: expense.amount, paidBy: expense.paidBy, sharedBy };
}
