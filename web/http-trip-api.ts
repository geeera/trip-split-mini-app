import { z } from 'zod';
import { type NewExpense, TripError } from '../src/domain/trip';
import type { TripApi, TripView } from '../src/domain/trip-api';

const viewSchema = z.object({
  you: z.string(),
  trip: z.object({
    members: z.array(z.object({ id: z.string(), name: z.string() })),
    expenses: z.array(
      z.object({
        id: z.string(), title: z.string(), amount: z.number().int(), paidBy: z.string(), addedBy: z.string(), sharedBy: z.array(z.string()),
      }),
    ),
  }),
});
const errorSchema = z.object({ error: z.string() });

export class HttpTripApi implements TripApi {
  constructor(private readonly initData: string) {}

  load(): Promise<TripView> {
    return this.send('GET', '/api/trip');
  }

  addExpense(expense: NewExpense): Promise<TripView> {
    return this.send('POST', '/api/expenses', expense);
  }

  removeExpense(id: string): Promise<TripView> {
    return this.send('DELETE', `/api/expenses/${encodeURIComponent(id)}`);
  }

  private async send(method: string, path: string, body?: unknown): Promise<TripView> {
    const response = await fetch(path, {
      method,
      headers: { authorization: `tma ${this.initData}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data: unknown = await response.json();
    if (response.ok) return viewSchema.parse(data);
    throw new TripError(errorSchema.safeParse(data).data?.error ?? 'Something went wrong');
  }
}
