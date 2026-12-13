import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError, api } from '../lib/api';
import { CATEGORIES } from '../lib/categories';
import { parseAmount, todayISO, toCents } from '../lib/format';
import { useSpace } from '../lib/queries';
import { useSession } from '../lib/session';
import { previewShares, seedValues } from '../lib/split';
import type { Expense, SplitType } from '../lib/types';
import { AmountInput } from './inputs';
import { SplitEditor } from './SplitEditor';
import { Button, Card, Field, Select, TextInput, Textarea } from './ui';

interface ExpenseFormProps {
  initial?: Expense;
  submitLabel: string;
  onSaved: (expense: Expense) => void;
  onCancel: () => void;
}

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function ExpenseForm({ initial, submitLabel, onSaved, onCancel }: ExpenseFormProps) {
  const { user } = useSession();
  const currentUserId = user?.id ?? 0;

  const spaceQuery = useSpace();
  const members = spaceQuery.data?.members ?? [];
  const currency = spaceQuery.data?.space.currency ?? 'EUR';

  const [description, setDescription] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amountCents) : '');
  const [category, setCategory] = useState(initial?.category ?? 'general');
  const [spentOn, setSpentOn] = useState(initial?.spentOn ?? todayISO());
  const [paidBy, setPaidBy] = useState<number>(initial?.paidBy ?? currentUserId);
  const [splitType, setSplitType] = useState<SplitType>(initial?.splitType ?? 'equal');
  const [selected, setSelected] = useState<Record<number, boolean>>({});
  const [values, setValues] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const initializedRef = useRef('');

  useEffect(() => {
    if (!spaceQuery.data) return;
    const ids = spaceQuery.data.members.map((member) => member.id);
    const signature = ids.join(',');
    if (initializedRef.current === signature) return;
    initializedRef.current = signature;

    if (initial) {
      const byUser = new Map(initial.shares.map((share) => [share.userId, share]));
      const nextSelected: Record<number, boolean> = {};
      const nextValues: Record<number, string> = {};
      for (const id of ids) {
        const share = byUser.get(id);
        nextSelected[id] = Boolean(share);
        if (!share) continue;
        if (initial.splitType === 'exact') {
          nextValues[id] = centsToInput(share.shareCents);
        } else if (initial.splitType === 'percent') {
          // Usa le percentuali originali salvate in `weight`. Se i pesi non sono
          // utilizzabili (dati storici senza pesi, somma diversa da 100) ricava
          // la percentuale dalla quota arrotondata, dichiarandolo implicitamente.
          const weightSum = initial.shares.reduce(
            (acc, entry) => acc + (Number.isFinite(entry.weight) ? entry.weight : 0),
            0,
          );
          const weightsUsable = Math.abs(weightSum - 100) <= 0.01;
          if (weightsUsable && Number.isFinite(share.weight) && share.weight >= 0) {
            nextValues[id] = String(Math.round(share.weight * 100) / 100);
          } else {
            const pct = initial.amountCents > 0 ? (share.shareCents / initial.amountCents) * 100 : 0;
            nextValues[id] = String(Math.round(pct * 100) / 100);
          }
        } else if (initial.splitType === 'shares') {
          nextValues[id] = String(share.weight);
        }
      }
      setSelected(nextSelected);
      setValues(nextValues);
      setPaidBy(initial.paidBy);
    } else {
      const nextSelected: Record<number, boolean> = {};
      for (const id of ids) nextSelected[id] = true;
      setSelected(nextSelected);
      setValues({});
      setPaidBy((previous) =>
        ids.includes(previous) ? previous : ids.includes(currentUserId) ? currentUserId : ids[0],
      );
    }
  }, [spaceQuery.data, initial, currentUserId]);

  function changeSplitType(next: SplitType) {
    const ids = members.filter((member) => selected[member.id]).map((member) => member.id);
    setValues(seedValues(next, ids, toCents(parseAmount(amount) ?? 0), values));
    setSplitType(next);
  }

  function changeSelection(next: Record<number, boolean>) {
    setSelected(next);
    if (splitType === 'shares') {
      const filled = { ...values };
      for (const member of members) {
        if (next[member.id] && !filled[member.id]) filled[member.id] = '1';
      }
      setValues(filled);
    } else if (splitType === 'percent') {
      const ids = members.filter((member) => next[member.id]).map((member) => member.id);
      setValues(seedValues('percent', ids, toCents(parseAmount(amount) ?? 0), values));
    }
  }

  function reseed() {
    const ids = members.filter((member) => selected[member.id]).map((member) => member.id);
    setValues(seedValues(splitType, ids, toCents(parseAmount(amount) ?? 0), values));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!description.trim()) {
      setError('Aggiungi una descrizione');
      return;
    }
    const amountValue = parseAmount(amount);
    if (amountValue === null || amountValue <= 0) {
      setError('Inserisci un importo valido');
      return;
    }
    const participantIds = members.filter((member) => selected[member.id]).map((member) => member.id);
    const preview = previewShares({
      amountCents: toCents(amountValue),
      splitType,
      participantIds,
      values,
      currency,
    });
    if (preview.error) {
      setError(preview.error);
      return;
    }

    const participants = participantIds.map((id) =>
      splitType === 'equal' ? { userId: id } : { userId: id, value: parseAmount(values[id] ?? '') ?? 0 },
    );

    setSaving(true);
    try {
      const payload = {
        description: description.trim(),
        amount: amountValue,
        category,
        spentOn,
        paidBy,
        splitType,
        participants,
        notes: notes.trim() ? notes.trim() : null,
      };
      const result = initial
        ? await api.patch<{ expense: Expense }>(`/expenses/${initial.id}`, payload)
        : await api.post<{ expense: Expense }>('/expenses', payload);
      onSaved(result.expense);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Errore imprevisto');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Card className="space-y-4 p-4 sm:p-5">
        <Field label="Descrizione" htmlFor="expense-description">
          <TextInput
            id="expense-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Spesa al supermercato, bolletta, cena…"
            maxLength={200}
            autoFocus={!initial}
            required
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Importo" htmlFor="expense-amount" className="min-w-0">
            <AmountInput id="expense-amount" value={amount} onChange={setAmount} currency={currency} />
          </Field>
          <Field label="Data" htmlFor="expense-date" className="min-w-0">
            <TextInput
              id="expense-date"
              type="date"
              value={spentOn}
              onChange={(event) => setSpentOn(event.target.value)}
              required
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria" htmlFor="expense-category">
            <Select
              id="expense-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Pagato da" htmlFor="expense-paidby">
            <Select
              id="expense-paidby"
              value={String(paidBy)}
              onChange={(event) => setPaidBy(Number(event.target.value))}
            >
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.id === currentUserId ? 'Tu' : member.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg text-ink">Divisione</h2>
          {splitType !== 'equal' && (
            <Button variant="ghost" size="sm" onClick={reseed}>
              Ricalcola
            </Button>
          )}
        </div>
        {members.length === 0 ? (
          <p className="text-sm text-muted">Carico i membri…</p>
        ) : (
          <SplitEditor
            members={members}
            currentUserId={currentUserId}
            currency={currency}
            amountCents={toCents(parseAmount(amount) ?? 0)}
            splitType={splitType}
            onSplitTypeChange={changeSplitType}
            selected={selected}
            onSelectedChange={changeSelection}
            values={values}
            onValuesChange={setValues}
          />
        )}
      </Card>

      <Card className="p-4 sm:p-5">
        <Field label="Note (facoltative)" htmlFor="expense-notes">
          <Textarea
            id="expense-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Dettagli utili per ricordare la spesa…"
            maxLength={2000}
          />
        </Field>
      </Card>

      {error && (
        <p className="text-sm text-negative" role="alert">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Annulla
        </Button>
        <Button type="submit" loading={saving} disabled={members.length === 0}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
