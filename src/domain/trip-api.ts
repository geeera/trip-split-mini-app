import type { MemberId, NewExpense, Trip } from './trip';

export interface TripView {
  readonly trip: Trip;
  readonly you: MemberId;
}

/** What the screen needs. The Mini App calls the server, the demo keeps everything in memory. */
export interface TripApi {
  load(): Promise<TripView>;
  addExpense(expense: NewExpense): Promise<TripView>;
  removeExpense(id: string): Promise<TripView>;
}
