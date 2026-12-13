import { Link } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { cx } from '../lib/cx';
import { formatMoney, formatSigned } from '../lib/format';
import type { CurrencyBalance, PublicUser } from '../lib/types';
import { Avatar } from './Avatar';

export function BalanceList({
  balances,
  members,
  currentUserId,
  linkSettlements = false,
}: {
  balances: CurrencyBalance;
  members: PublicUser[];
  currentUserId: number;
  linkSettlements?: boolean;
}) {
  const [netsRef] = useAutoAnimate<HTMLUListElement>({ duration: 220, easing: 'ease-out' });
  const [transfersRef] = useAutoAnimate<HTMLUListElement>({ duration: 220, easing: 'ease-out' });
  const byId = new Map(members.map((member) => [member.id, member]));
  const nonZero = balances.nets.filter((net) => net.netCents !== 0);
  const hasTransfers = balances.transfers.length > 0;

  // I saldi netti possono essere tutti zero pur restando trasferimenti tra
  // coppie (compensazioni tra persone): "Tutti in pari" solo se non c'è nulla
  // da regolare.
  if (nonZero.length === 0 && !hasTransfers) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-positive/25 bg-positive-soft px-3 py-2.5 text-sm text-positive">
        <CheckCircle2 className="h-4 w-4" aria-hidden />
        Tutti in pari.
      </p>
    );
  }

  const maxAbs = Math.max(...nonZero.map((net) => Math.abs(net.netCents)), 1);

  return (
    <div className="space-y-3">
      {nonZero.length === 0 && hasTransfers && (
        <p className="rounded-xl border border-line bg-white/[0.02] px-3 py-2.5 text-sm text-muted">
          I saldi netti sono in pari, ma restano trasferimenti tra coppie da
          regolare.
        </p>
      )}
      <ul ref={netsRef} className="space-y-2">
        {balances.nets.map((net) => {
          const member = byId.get(net.userId);
          if (!member) return null;
          const isMe = net.userId === currentUserId;
          const width = (Math.abs(net.netCents) / maxAbs) * 50;
          return (
            <li key={net.userId} className="rounded-xl px-1 py-1.5">
              <div className="flex items-center gap-3">
                <Avatar user={member} size="sm" />
                <span className="flex-1 text-sm text-ink">{isMe ? 'Tu' : member.name}</span>
                <span
                  className={cx(
                    'font-display text-lg leading-none tnum',
                    net.netCents > 0 ? 'text-positive' : net.netCents < 0 ? 'text-negative' : 'text-muted',
                  )}
                >
                  {formatSigned(net.netCents, balances.currency)}
                </span>
              </div>
              {net.netCents !== 0 && (
                <div className="relative ml-11 mt-2 h-1.5 rounded-full bg-white/[0.06]" aria-hidden>
                  <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/15" />
                  <span
                    className={cx(
                      'absolute top-0 h-full rounded-full',
                      net.netCents > 0
                        ? 'left-1/2 bg-[linear-gradient(90deg,var(--color-positive),rgba(94,230,168,0.35))] shadow-[0_0_10px_-2px_rgba(94,230,168,0.6)]'
                        : 'right-1/2 bg-[linear-gradient(270deg,var(--color-negative),rgba(255,122,107,0.35))] shadow-[0_0_10px_-2px_rgba(255,122,107,0.6)]',
                    )}
                    style={{
                      width: `${width}%`,
                      transformOrigin: net.netCents > 0 ? 'left' : 'right',
                      animation: 'grow-x 0.9s cubic-bezier(0.22, 1, 0.36, 1) both',
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {balances.transfers.length > 0 && (
        <div className="rounded-xl border border-line bg-white/[0.02] p-3">
          <p className="label mb-2">Come pareggiare</p>
          <ul ref={transfersRef} className="space-y-1">
            {balances.transfers.map((transfer, index) => {
              const from = byId.get(transfer.fromUserId);
              const to = byId.get(transfer.toUserId);
              if (!from || !to) return null;

              const content = (
                <span className="flex items-center gap-2 text-sm">
                  <span className="font-medium text-ink">
                    {transfer.fromUserId === currentUserId ? 'Tu' : from.name}
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted" aria-hidden />
                  <span className="font-medium text-ink">
                    {transfer.toUserId === currentUserId ? 'tu' : to.name}
                  </span>
                  <span className="ml-auto font-display text-base tnum text-ink">
                    {formatMoney(transfer.amountCents, balances.currency)}
                  </span>
                </span>
              );

              if (linkSettlements) {
                const amount = (transfer.amountCents / 100).toFixed(2);
                return (
                  <li key={index}>
                    <Link
                      to={`/saldature/nuova?from=${transfer.fromUserId}&to=${transfer.toUserId}&amount=${amount}`}
                      className="block rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {content}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={index} className="px-2 py-1.5">
                  {content}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
