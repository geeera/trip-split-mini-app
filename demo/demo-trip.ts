import { type Expense, type Member, type MemberId, type NewExpense, TripError, validateExpense } from '../src/domain/trip';
import type { TripApi, TripView } from '../src/domain/trip-api';

const members: readonly Member[] = [
  { id: 'ira', name: 'Ira' },
  { id: 'max', name: 'Max' },
  { id: 'sonya', name: 'Sonya' },
  { id: 'denys', name: 'Denys' },
];
const everyone = members.map(({ id }) => id);

const sampleExpenses: readonly Expense[] = [
  { id: '4', title: 'Cheese and bread', amount: 46_050, paidBy: 'sonya', sharedBy: everyone, addedBy: 'sonya' },
  { id: '3', title: 'Cable car', amount: 90_000, paidBy: 'max', sharedBy: ['ira', 'max', 'sonya'], addedBy: 'max' },
  { id: '2', title: 'Fuel', amount: 215_000, paidBy: 'max', sharedBy: everyone, addedBy: 'max' },
  { id: '1', title: 'Cabin for two nights', amount: 480_000, paidBy: 'ira', sharedBy: everyone, addedBy: 'ira' },
];

/** One trip in memory that several phones look at. Applies the same rules as the server. */
export class DemoTrip {
  private expenses = sampleExpenses;
  private readonly listeners: (() => void)[] = [];

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  connect(you: MemberId): TripApi {
    const view = (): TripView => ({ trip: { members, expenses: this.expenses }, you });
    return {
      load: async () => view(),
      addExpense: async (expense: NewExpense) => {
        this.change([{ ...validateExpense(expense, members), id: crypto.randomUUID(), addedBy: you }, ...this.expenses]);
        return view();
      },
      removeExpense: async (id: string) => {
        if (!this.expenses.some((expense) => expense.id === id && expense.addedBy === you)) {
          throw new TripError('Only the person who added an expense can remove it');
        }
        this.change(this.expenses.filter((expense) => expense.id !== id));
        return view();
      },
    };
  }

  private change(expenses: readonly Expense[]): void {
    this.expenses = expenses;
    for (const listener of this.listeners) listener();
  }
}
