import React from 'react';
import type { PaymentMethod } from '../../types';
import type { RoomDetailTab } from './helpers';

export type RoomStatusTone = 'available' | 'occupied' | 'cleaning' | 'maintenance';

function getStayTabStyle(status: RoomStatusTone, active: boolean): string {
  switch (status) {
    case 'occupied':
      return active
        ? 'bg-rose-200/85 text-rose-950 border-b-rose-700 dark:bg-rose-900/65 dark:text-rose-50 dark:border-b-rose-400'
        : 'bg-rose-100/80 text-rose-900 border-b-transparent hover:bg-rose-200/65 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60';
    case 'cleaning':
      return active
        ? 'bg-sky-200/85 text-sky-950 border-b-sky-700 dark:bg-sky-900/65 dark:text-sky-50 dark:border-b-sky-400'
        : 'bg-sky-100/80 text-sky-900 border-b-transparent hover:bg-sky-200/65 dark:bg-sky-950/50 dark:text-sky-200 dark:hover:bg-sky-900/60';
    case 'maintenance':
      return active
        ? 'bg-slate-200/90 text-slate-900 border-b-slate-600 dark:bg-slate-700/75 dark:text-slate-100 dark:border-b-slate-400'
        : 'bg-slate-100/90 text-slate-700 border-b-transparent hover:bg-slate-200/70 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-700/60';
    case 'available':
    default:
      return active
        ? 'bg-emerald-200/85 text-emerald-950 border-b-emerald-700 dark:bg-emerald-900/65 dark:text-emerald-50 dark:border-b-emerald-400'
        : 'bg-emerald-100/80 text-emerald-900 border-b-transparent hover:bg-emerald-200/65 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60';
  }
}

function getReservationTabStyle(hasReservation: boolean, active: boolean): string {
  if (hasReservation) {
    return active
      ? 'bg-amber-200/85 text-amber-950 border-b-amber-700 dark:bg-amber-900/65 dark:text-amber-50 dark:border-b-amber-400'
      : 'bg-amber-100/80 text-amber-900 border-b-transparent hover:bg-amber-200/65 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60';
  }
  return active
    ? 'bg-[var(--app-surface)] text-[var(--theme-accent-primary)] border-b-[var(--theme-accent-primary)]'
    : 'bg-[var(--app-surface-subtle)]/70 text-[var(--theme-text-muted)] border-b-transparent hover:text-[var(--theme-text-main)] hover:bg-[var(--app-surface-subtle)]';
}

export const RoomDetailTabs: React.FC<{
  activeTab: RoomDetailTab;
  onChange: (tab: RoomDetailTab) => void;
  stayLabel: string;
  reservationLabel: string;
  roomStatus: RoomStatusTone;
  hasReservationBadge: boolean;
  pendingConvertBadge: boolean;
}> = ({
  activeTab,
  onChange,
  stayLabel,
  reservationLabel,
  roomStatus,
  hasReservationBadge,
  pendingConvertBadge,
}) => {
  const stayActive = activeTab === 'stay';
  const resActive = activeTab === 'reservation';

  return (
    <div
      role="tablist"
      className="grid grid-cols-2 border-b border-[var(--theme-border-soft)] bg-[var(--app-surface)] shrink-0"
    >
      <button
        type="button"
        role="tab"
        aria-selected={stayActive}
        onClick={() => onChange('stay')}
        className={`py-2.5 px-3 text-sm transition-colors cursor-pointer border-0 border-b-[2.5px] inline-flex items-center justify-center gap-2 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-accent-primary)] ${
          stayActive ? 'font-extrabold' : 'font-bold opacity-85 hover:opacity-100'
        } ${getStayTabStyle(roomStatus, stayActive)}`}
      >
        <span>{stayLabel}</span>
        {pendingConvertBadge && (
          <span className="w-2 h-2 rounded-full bg-sky-600 dark:bg-sky-400 shrink-0" />
        )}
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={resActive}
        onClick={() => onChange('reservation')}
        className={`py-2.5 px-3 text-sm transition-colors cursor-pointer border-0 border-b-[2.5px] border-s border-s-[var(--theme-border-soft)] inline-flex items-center justify-center gap-2 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--theme-accent-primary)] ${
          resActive ? 'font-extrabold' : 'font-bold opacity-85 hover:opacity-100'
        } ${getReservationTabStyle(hasReservationBadge, resActive)}`}
      >
        <span>{reservationLabel}</span>
        {hasReservationBadge && (
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
        )}
      </button>
    </div>
  );
};

export const InlinePaymentSelector: React.FC<{
  options: PaymentMethod[];
  value: PaymentMethod;
  onChange: (val: PaymentMethod) => void;
  formatLabel: (method: PaymentMethod) => string;
  disabled?: boolean;
  label: string;
}> = ({ options, value, onChange, formatLabel, disabled = false, label }) => {
  return (
    <div className="space-y-1">
      <div className="text-xs font-bold text-[var(--theme-text-muted)]">{label}</div>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-nowrap items-center justify-between gap-1 rounded-lg border border-[var(--theme-border-soft)] bg-[var(--app-surface-subtle)] p-1 overflow-x-auto"
      >
        {options.map((opt) => {
          const active = value === opt;
          return (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(opt)}
              className={`relative flex-1 min-w-fit text-xs px-1.5 py-1 rounded-md border-0 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap text-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--theme-accent-primary)] ${
                active
                  ? 'bg-[var(--app-surface)] text-[var(--theme-accent-primary)] font-extrabold ring-1 ring-[var(--theme-border-accent)]'
                  : 'bg-transparent text-[var(--theme-text-muted)] font-bold hover:text-[var(--theme-text-main)] hover:bg-[var(--app-surface)]/50'
              }`}
            >
              {formatLabel(opt)}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const SummaryMetricCard: React.FC<{
  label: string;
  value: string;
  tone?: 'neutral' | 'emerald' | 'rose' | 'amber';
  className?: string;
}> = ({ label, value, tone = 'neutral', className = '' }) => {
  const valueToneClass =
    tone === 'emerald'
      ? 'text-emerald-700 dark:text-emerald-400'
      : tone === 'rose'
        ? 'text-rose-600 dark:text-rose-400'
        : tone === 'amber'
          ? 'text-amber-700 dark:text-amber-400'
          : 'text-[var(--theme-text-main)]';

  return (
    <div
      className={`h-9 px-3 rounded-lg bg-[var(--app-surface-subtle)] border border-[var(--theme-border-soft)] flex items-center justify-between gap-2 select-none ${className}`}
      aria-readonly="true"
    >
      <span className="text-[11px] font-bold text-[var(--theme-text-muted)] truncate">
        {label}
      </span>
      <span className={`text-xs sm:text-sm font-extrabold tabular-nums whitespace-nowrap ${valueToneClass}`}>
        {value}
      </span>
    </div>
  );
};

export const InlineFieldError: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;
  return (
    <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-0.5 mb-0 leading-snug">
      {message}
    </p>
  );
};
