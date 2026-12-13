import { cx } from '../lib/cx';
import { currencySymbol, formatMoney } from '../lib/format';
import { previewShares } from '../lib/split';
import type { PublicUser, SplitType } from '../lib/types';
import { Avatar } from './Avatar';
import { Segmented } from './ui';

const OPTIONS: { value: SplitType; label: string }[] = [
  { value: 'equal', label: 'Equa' },
  { value: 'exact', label: 'Importi' },
  { value: 'percent', label: '%' },
  { value: 'shares', label: 'Quote' },
];

const UNIT: Record<Exclude<SplitType, 'equal' | 'exact'>, string> = {
  percent: '%',
  shares: '×',
};

export function SplitEditor({
  members,
  currentUserId,
  currency,
  amountCents,
  splitType,
  onSplitTypeChange,
  selected,
  onSelectedChange,
  values,
  onValuesChange,
}: {
  members: PublicUser[];
  currentUserId: number;
  currency: string;
  amountCents: number;
  splitType: SplitType;
  onSplitTypeChange: (type: SplitType) => void;
  selected: Record<number, boolean>;
  onSelectedChange: (next: Record<number, boolean>) => void;
  values: Record<number, string>;
  onValuesChange: (next: Record<number, string>) => void;
}) {
  const participantIds = members.filter((member) => selected[member.id]).map((member) => member.id);
  const preview = previewShares({ amountCents, splitType, participantIds, values, currency });
  const unit =
    splitType === 'equal' ? null : splitType === 'exact' ? currencySymbol(currency) : UNIT[splitType];

  return (
    <div className="space-y-4">
      <Segmented options={OPTIONS} value={splitType} onChange={onSplitTypeChange} ariaLabel="Tipo di divisione" />

      <ul className="space-y-1">
        {members.map((member) => {
          const active = Boolean(selected[member.id]);
          return (
            <li
              key={member.id}
              className={cx('flex items-center gap-3 rounded-xl px-1 py-1.5', !active && 'opacity-60')}
            >
              <label className="flex flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => onSelectedChange({ ...selected, [member.id]: !active })}
                  className="h-4 w-4 rounded border-line"
                  style={{ accentColor: 'var(--color-primary)' }}
                />
                <Avatar user={member} size="sm" />
                <span className="text-sm font-medium text-ink">
                  {currentUserId === member.id ? 'Tu' : member.name}
                </span>
              </label>

              {active &&
                (splitType === 'equal' ? (
                  <span className="text-sm tnum text-ink-soft">
                    {formatMoney(preview.shares.get(member.id) ?? 0, currency)}
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={values[member.id] ?? ''}
                      onChange={(event) => onValuesChange({ ...values, [member.id]: event.target.value })}
                      aria-label={`${unit === '%' ? 'Percentuale' : unit === '×' ? 'Quote' : 'Importo'} per ${member.name}`}
                      className="w-20 rounded-lg border border-line bg-white/5 px-2 py-1 text-right text-sm tnum text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <span className="w-4 text-xs text-muted">{unit}</span>
                  </span>
                ))}
            </li>
          );
        })}
      </ul>

      <div className="flex items-start justify-between gap-3 text-xs">
        <span className={preview.error ? 'text-negative' : 'text-muted'} role={preview.error ? 'alert' : undefined}>
          {preview.error ?? preview.helper}
        </span>
        <span className="shrink-0 tnum text-muted">
          {amountCents > 0 ? formatMoney(amountCents, currency) : ''}
        </span>
      </div>
    </div>
  );
}
