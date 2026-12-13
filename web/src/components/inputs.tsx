import { cx } from '../lib/cx';
import { currencySymbol } from '../lib/format';
import { Select, inputClass } from './ui';

const CURRENCIES = [
  { code: 'EUR', label: 'Euro (€)' },
  { code: 'USD', label: 'Dollaro USA ($)' },
  { code: 'GBP', label: 'Sterlina (£)' },
  { code: 'CHF', label: 'Franco svizzero (CHF)' },
  { code: 'CAD', label: 'Dollaro canadese (CA$)' },
  { code: 'AUD', label: 'Dollaro australiano (A$)' },
];

export function CurrencySelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
      {CURRENCIES.map((currency) => (
        <option key={currency.code} value={currency.code}>
          {currency.label}
        </option>
      ))}
    </Select>
  );
}

export function AmountInput({
  id,
  value,
  onChange,
  currency,
  autoFocus,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  currency: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0,00"
        aria-label="Importo"
        className={cx(inputClass, 'pr-12 font-display text-2xl tnum')}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-muted">
        {currencySymbol(currency)}
      </span>
    </div>
  );
}
