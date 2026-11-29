import React, { useLayoutEffect, useRef, useState } from 'react';
import { UiInput } from './NeirUI.tsx';

type Props = {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  description?: string;
  length?: number;
};

/** One accessible native field with a segmented visual treatment.
 * A single value preserves paste, selection, keyboard navigation, and API contracts.
 */
export function UiDigitInput({ id, value, onValueChange, readOnly = false, required,
  invalid, description, length = 15 }: Props) {
  const slots = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [selection, setSelection] = useState<[number, number]>([0, 0]);
  const syncSelection = (el: HTMLInputElement) => {
    setSelection([el.selectionStart ?? value.length, el.selectionEnd ?? value.length]);
  };
  // Apply the caret during the controlled value's commit, before another key can run.
  useLayoutEffect(() => {
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    if (caret !== null && input.current && document.activeElement === input.current) {
      input.current.setSelectionRange(caret, caret);
      setSelection([caret, caret]);
    }
  }, [value]);
  const [start, end] = selection;
  const active = Math.min(start, length - 1);

  return <span className={'neir-ui-digit-input' + (readOnly ? ' is-readonly' : '') + (invalid ? ' is-invalid' : '')} dir="ltr">
    <span className="neir-ui-digit-slots" ref={slots} aria-hidden="true" style={{ '--neir-digit-count': length } as React.CSSProperties}>
      {Array.from({ length }, (_, index) => <span key={index}
        className={'neir-ui-digit-slot' + (focused && index === active ? ' is-active' : '') +
          (focused && index >= start && index < end ? ' is-selected' : '')}>
        {value[index] ?? ''}
      </span>)}
    </span>
    <UiInput id={id} ref={input} className="neir-ui-digit-native" type="text"
      value={value} maxLength={length} readOnly={readOnly} required={required}
      inputMode="numeric" autoComplete="off" aria-invalid={invalid} aria-description={description}
      onFocus={event => { setFocused(true); syncSelection(event.currentTarget); }}
      onBlur={() => setFocused(false)}
      onSelect={event => syncSelection(event.currentTarget)}
      onChange={event => {
        onValueChange(event.currentTarget.value.replace(/\D/g, '').slice(0, length));
        syncSelection(event.currentTarget);
      }}
      onPaste={event => {
        if (readOnly) return;
        const digits = event.clipboardData.getData('text').replace(/\D/g, '');
        event.preventDefault();
        if (!digits) return;
        const el = event.currentTarget;
        const from = el.selectionStart ?? value.length;
        const to = el.selectionEnd ?? from;
        const inserted = digits.slice(0, Math.max(0, length - (value.length - (to - from))));
        const next = value.slice(0, from) + inserted + value.slice(to);
        const caret = from + inserted.length;
        if (next === value) {
          el.setSelectionRange(caret, caret);
        } else {
          pendingCaret.current = caret;
          onValueChange(next);
        }
        setSelection([caret, caret]);
      }}
      onClick={event => {
        if (readOnly || !event.detail || !slots.current) return;
        const boxes = Array.from(slots.current.children);
        const index = boxes.findIndex(box => {
          const rect = box.getBoundingClientRect();
          return event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom;
        });
        if (index < 0) return;
        const from = Math.min(index, value.length);
        const to = Math.min(from + 1, value.length);
        event.currentTarget.setSelectionRange(from, to);
        syncSelection(event.currentTarget);
      }} />
  </span>;
}
