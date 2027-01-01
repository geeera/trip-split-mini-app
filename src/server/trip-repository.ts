import { DatabaseSync } from 'node:sqlite';
import type { Expense, Member, NewExpense, Trip } from '../domain/trip';

export class TripRepository {
  private readonly database: DatabaseSync;

  constructor(path: string) {
    this.database = new DatabaseSync(path);
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS members (
        trip_id TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (trip_id, id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS expenses (
        position INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, trip_id TEXT NOT NULL,
        title TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0),
        paid_by TEXT NOT NULL, added_by TEXT NOT NULL,
        FOREIGN KEY (trip_id, paid_by) REFERENCES members (trip_id, id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS expense_shares (
        expense_id TEXT NOT NULL REFERENCES expenses (id) ON DELETE CASCADE, member_id TEXT NOT NULL,
        PRIMARY KEY (expense_id, member_id)
      ) STRICT;
    `);
  }

  /** Adds a member, or renames the one who changed their name in Telegram. */
  saveMember(tripId: string, { id, name }: Member): void {
    this.database
      .prepare('INSERT INTO members (trip_id, id, name) VALUES (?, ?, ?) ON CONFLICT (trip_id, id) DO UPDATE SET name = excluded.name')
      .run(tripId, id, name);
  }

  find(tripId: string): Trip {
    const members = this.database.prepare('SELECT id, name FROM members WHERE trip_id = ? ORDER BY rowid').all(tripId);
    const shares = this.database
      .prepare('SELECT expense_id, member_id FROM expense_shares JOIN expenses ON expenses.id = expense_id WHERE trip_id = ?')
      .all(tripId);
    const sharedBy = Map.groupBy(shares, (share) => String(share['expense_id']));
    return {
      members: members.map(({ id, name }) => ({ id: String(id), name: String(name) })),
      expenses: this.database
        .prepare('SELECT id, title, amount, paid_by, added_by FROM expenses WHERE trip_id = ? ORDER BY position DESC')
        .all(tripId)
        .map((row) => ({
          id: String(row['id']), title: String(row['title']), amount: Number(row['amount']),
          paidBy: String(row['paid_by']), addedBy: String(row['added_by']),
          sharedBy: (sharedBy.get(String(row['id'])) ?? []).map((share) => String(share['member_id'])),
        })),
    };
  }

  addExpense(tripId: string, { id, title, amount, paidBy, addedBy, sharedBy }: Expense): void {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      this.database
        .prepare('INSERT INTO expenses (id, trip_id, title, amount, paid_by, added_by) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, tripId, title, amount, paidBy, addedBy);
      const insertShare = this.database.prepare('INSERT INTO expense_shares (expense_id, member_id) VALUES (?, ?)');
      for (const memberId of sharedBy satisfies NewExpense['sharedBy']) insertShare.run(id, memberId);
      this.database.exec('COMMIT');
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  /** Returns false when the expense is not in this trip or was added by someone else. */
  removeExpense(tripId: string, id: string, addedBy: string): boolean {
    return this.database.prepare('DELETE FROM expenses WHERE id = ? AND trip_id = ? AND added_by = ?').run(id, tripId, addedBy).changes > 0;
  }

  close(): void {
    this.database.close();
  }
}
