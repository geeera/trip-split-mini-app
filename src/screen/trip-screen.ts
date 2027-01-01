import { calculateBalances, settleUp } from '../domain/balance';
import { formatMoney } from '../domain/money';
import { type Member, type MemberId, TripError } from '../domain/trip';
import type { TripApi, TripView } from '../domain/trip-api';
import { create } from './dom';
import { createExpenseForm } from './expense-form';
import './trip-screen.css';

/** Tallest balance bar, in pixels. */
const MAX_BAR = 62;

export interface TripScreen {
  refresh(): Promise<void>;
}

export function createTripScreen(root: HTMLElement, api: TripApi): TripScreen {
  const headline = create('h2');
  const chart = create('div', { class: 'chart' });
  const transfers = create('ul', { class: 'transfers' });
  const message = create('p', { class: 'message', attributes: { role: 'status' } });
  const expenses = create('ul', { class: 'expenses' });
  const form = createExpenseForm((expense) => run(() => api.addExpense(expense)));
  const bars = new Map<MemberId, { column: HTMLElement; bar: HTMLElement; label: HTMLElement }>();
  root.classList.add('trip');
  root.replaceChildren(headline, chart, transfers, form.element, message, expenses);

  async function run(action: () => Promise<TripView>): Promise<boolean> {
    try {
      render(await action());
      message.textContent = '';
      return true;
    } catch (error) {
      if (!(error instanceof TripError)) console.error('The trip request failed', error);
      message.textContent = error instanceof TripError ? error.message : 'No connection. Try again.';
      return false;
    }
  }

  function renderChart(members: readonly Member[], balances: ReadonlyMap<MemberId, number>): void {
    const largest = Math.max(1, ...[...balances.values()].map(Math.abs));
    for (const { id, name } of members) {
      // Columns are reused, so that the bars move from the old value to the new one.
      let entry = bars.get(id);
      if (!entry) {
        const bar = create('i');
        const label = create('b');
        entry = { bar, label, column: create('div', {}, create('div', { class: 'space' }, bar), create('span', {}, name), label) };
        bars.set(id, entry);
        chart.append(entry.column);
      }
      const balance = balances.get(id) ?? 0;
      entry.bar.style.height = `${Math.max(3, Math.round((Math.abs(balance) / largest) * MAX_BAR))}px`;
      entry.column.className = balance < 0 ? 'owes' : 'gets';
      // Four columns on a phone have no room for kopiykas; the transfers below are exact.
      entry.label.textContent = formatMoney(Math.round(balance / 100) * 100);
    }
  }

  function render({ trip, you }: TripView): void {
    const names = new Map(trip.members.map(({ id, name }) => [id, id === you ? 'You' : name]));
    const nameOf = (id: MemberId) => names.get(id) ?? 'Someone';
    const balances = calculateBalances(trip.members, trip.expenses);
    const yours = balances.get(you) ?? 0;
    headline.textContent = yours === 0 ? 'You are even' : yours > 0 ? `You get back ${formatMoney(yours)}` : `You owe ${formatMoney(yours).slice(1)}`;
    renderChart(trip.members, balances);
    transfers.replaceChildren(
      ...settleUp(balances).map(({ from, to, amount }) =>
        create('li', { class: from === you || to === you ? 'yours' : '' }, create('span', {}, `${nameOf(from)} → ${nameOf(to)}`), create('b', {}, formatMoney(amount))),
      ),
    );
    form.update(trip.members, you);
    expenses.replaceChildren(
      ...trip.expenses.map(({ id, title, amount, paidBy, sharedBy, addedBy }) =>
        create(
          'li', {},
          create('div', {}, create('strong', {}, title), create('small', {}, `${nameOf(paidBy)} paid, shared by ${sharedBy.length}`)),
          create('b', {}, formatMoney(amount)),
          addedBy === you
            ? create('button', { attributes: { type: 'button', 'aria-label': `Remove ${title}` }, onClick: () => void run(() => api.removeExpense(id)) }, '×')
            : null,
        ),
      ),
    );
  }

  const refresh = async (): Promise<void> => void (await run(() => api.load()));
  void refresh();
  return { refresh };
}
