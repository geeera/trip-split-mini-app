import { parseMoney } from '../domain/money';
import { MAX_TITLE_LENGTH, type Member, type MemberId, type NewExpense } from '../domain/trip';
import { create } from './dom';

export interface ExpenseForm {
  readonly element: HTMLElement;
  update(members: readonly Member[], you: MemberId): void;
}

/** Keeps its own fields, so that news from other people does not erase what is being typed. */
export function createExpenseForm(onSubmit: (expense: NewExpense) => Promise<boolean>): ExpenseForm {
  const title = create('input', { attributes: { placeholder: 'What for?', 'aria-label': 'What for?', maxlength: String(MAX_TITLE_LENGTH), autocomplete: 'off' } });
  const amount = create('input', { attributes: { placeholder: '0 ₴', 'aria-label': 'Amount in hryvnias', inputmode: 'decimal', autocomplete: 'off' } });
  const payer = create('select', { attributes: { 'aria-label': 'Who paid' } });
  const people = create('div', { class: 'people', attributes: { role: 'group', 'aria-label': 'Shared by' } });
  const submit = create('button', { class: 'main', attributes: { type: 'button' }, onClick: () => void send() }, 'Add expense');
  const excluded = new Set<MemberId>();
  let members: readonly Member[] = [];

  async function send(): Promise<void> {
    if (submit.disabled) return;
    submit.disabled = true;
    const isSaved = await onSubmit({
      title: title.value,
      // Zero is refused by the same rule as any other wrong amount.
      amount: parseMoney(amount.value) ?? 0,
      paidBy: payer.value,
      sharedBy: members.filter(({ id }) => !excluded.has(id)).map(({ id }) => id),
    });
    submit.disabled = false;
    if (!isSaved) return;
    title.value = '';
    amount.value = '';
    excluded.clear();
    renderPeople();
  }

  function renderPeople(): void {
    people.replaceChildren(
      ...members.map(({ id, name }) => {
        const toggle = create('button', { attributes: { type: 'button', 'aria-pressed': String(!excluded.has(id)) } }, name);
        toggle.addEventListener('click', () => {
          if (!excluded.delete(id)) excluded.add(id);
          toggle.setAttribute('aria-pressed', String(!excluded.has(id)));
        });
        return toggle;
      }),
    );
  }

  amount.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') void send();
  });

  return {
    element: create(
      'section', { class: 'form' },
      create('div', { class: 'row' }, title, amount),
      create('label', { class: 'row' }, create('span', {}, 'Paid by'), payer),
      create('p', {}, 'Shared by'), people, submit,
    ),
    update(nextMembers, you) {
      const isSame = nextMembers.length === members.length && nextMembers.every(({ id, name }, index) => members[index]?.id === id && members[index]?.name === name);
      if (isSame) return;
      const selected = payer.value || you;
      members = nextMembers;
      payer.replaceChildren(...members.map(({ id, name }) => create('option', { attributes: { value: id } }, name)));
      payer.value = selected;
      renderPeople();
    },
  };
}
