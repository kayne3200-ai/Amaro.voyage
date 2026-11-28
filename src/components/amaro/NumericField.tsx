import React, { useEffect, useRef, useState } from 'react';

export interface NumericFieldProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'onBlur' | 'min' | 'max' | 'step'
  > {
  value: number;
  onValueChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  allowEmptyDefault?: number;
}

/**
 * A3: Numeric input buffered as a string so the user can clear the field
 * completely (e.g. erase "1" and type "3" to get 3 instead of 13).
 * Min/max bounds and numeric coercion are applied on blur, not mid-typing.
 */
export const NumericField: React.FC<NumericFieldProps> = ({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  allowEmptyDefault,
  onFocus,
  ...rest
}) => {
  const allowDecimals = step < 1 || String(step).includes('.');
  const [draft, setDraft] = useState<string>(() =>
    Number.isFinite(value) ? String(value) : ''
  );
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(Number.isFinite(value) ? String(value) : '');
    }
  }, [value]);

  const commitDraft = (raw: string) => {
    const cleaned = raw.replace(',', '.').trim();
    const fallback =
      typeof allowEmptyDefault === 'number'
        ? allowEmptyDefault
        : typeof min === 'number'
        ? min
        : 0;
    let parsed = cleaned === '' ? fallback : Number(cleaned);
    if (!Number.isFinite(parsed)) {
      parsed = fallback;
    }
    if (!allowDecimals) {
      parsed = Math.round(parsed);
    }
    if (typeof min === 'number') {
      parsed = Math.max(min, parsed);
    }
    if (typeof max === 'number') {
      parsed = Math.min(max, parsed);
    }
    setDraft(String(parsed));
    onValueChange(parsed);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowDecimals ? 'decimal' : 'numeric'}
      value={draft}
      onFocus={(e) => {
        focusedRef.current = true;
        onFocus?.(e);
      }}
      onChange={(e) => {
        const nextRaw = e.target.value;
        const pattern = allowDecimals ? /^-?\d*[.,]?\d*$/ : /^-?\d*$/;
        if (!pattern.test(nextRaw)) return;
        setDraft(nextRaw);
        const normalized = nextRaw.replace(',', '.').trim();
        if (normalized !== '' && normalized !== '-' && !normalized.endsWith('.')) {
          const num = Number(normalized);
          if (Number.isFinite(num)) {
            onValueChange(allowDecimals ? num : Math.round(num));
          }
        }
      }}
      onBlur={(e) => {
        focusedRef.current = false;
        commitDraft(e.target.value);
      }}
    />
  );
};
