'use client';

import React, {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SelectOption {
  value: string;
  label: string;
  disabled: boolean;
}

export interface CustomSelectChangeEvent {
  target: { value: string };
}

export interface CustomSelectProps {
  value: string;
  onChange: (event: CustomSelectChangeEvent) => void;
  /** `<option>` elements, exactly like a native `<select>`. */
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  title?: string;
}

interface PanelPosition {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
  placement: 'top' | 'bottom';
}

function nodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement(node)) {
    return nodeText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function collectOptions(children: React.ReactNode, out: SelectOption[]) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      disabled?: boolean;
      children?: React.ReactNode;
    };
    if (child.type === React.Fragment) {
      collectOptions(props.children, out);
      return;
    }
    if (child.type === 'option') {
      const label = nodeText(props.children);
      out.push({
        value: props.value !== undefined ? String(props.value) : label,
        label,
        disabled: Boolean(props.disabled),
      });
    }
  });
}

const ITEM_HEIGHT = 34;
const PANEL_MAX_HEIGHT = 288;
const PANEL_GAP = 4;
const VIEWPORT_MARGIN = 8;

/**
 * Drop-in replacement for a native `<select>` that renders a fully styled,
 * animated, keyboard-accessible dropdown. It accepts the same `<option>`
 * children, `value`, `onChange` (with `e.target.value`), `className`,
 * `disabled`, `required` and `title` props.
 */
export function CustomSelect({
  value,
  onChange,
  children,
  className,
  disabled,
  required,
  title,
}: CustomSelectProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<PanelPosition | null>(null);

  const options = useMemo(() => {
    const out: SelectOption[] = [];
    collectOptions(children, out);
    return out;
  }, [children]);

  const selectedIndex = options.findIndex((o) => o.value === String(value ?? ''));
  // Mirrors native behaviour: when no option matches, the first one is shown.
  const displayOption = options[selectedIndex >= 0 ? selectedIndex : 0];

  const close = useCallback(() => setOpen(false), []);

  const openPanel = useCallback(() => {
    if (disabled) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }, [disabled, options, selectedIndex]);

  const choose = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || option.disabled) return;
      onChange({ target: { value: option.value } });
      setOpen(false);
      triggerRef.current?.focus();
    },
    [onChange, options]
  );

  // Position the floating panel relative to the trigger (flips upward when needed).
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN - PANEL_GAP;
    const spaceAbove = rect.top - VIEWPORT_MARGIN - PANEL_GAP;
    const desired = Math.min(options.length * ITEM_HEIGHT + 8, PANEL_MAX_HEIGHT);
    const placeTop = spaceBelow < desired && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 160);
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left),
      Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN)
    );
    setPosition({
      left,
      width,
      placement: placeTop ? 'top' : 'bottom',
      maxHeight: Math.max(120, Math.min(PANEL_MAX_HEIGHT, placeTop ? spaceAbove : spaceBelow)),
      top: placeTop ? undefined : rect.bottom + PANEL_GAP,
      bottom: placeTop ? window.innerHeight - rect.top + PANEL_GAP : undefined,
    });
  }, [open, options.length]);

  // Close on outside click, resize, or scroll outside the panel.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onScroll(e: Event) {
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, close]);

  // Keep the keyboard-highlighted option visible.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    panelRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, position]);

  function moveActive(step: 1 | -1) {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < options.length; i++) {
      next = (next + step + options.length) % options.length;
      if (!options[next].disabled) break;
    }
    setActiveIndex(next);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openPanel();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        moveActive(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveActive(-1);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(options.findIndex((o) => !o.disabled));
        break;
      case 'End': {
        e.preventDefault();
        for (let i = options.length - 1; i >= 0; i--) {
          if (!options[i].disabled) {
            setActiveIndex(i);
            break;
          }
        }
        break;
      }
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(activeIndex);
        break;
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  }

  const fullWidth = /(^|\s)w-full(\s|$)/.test(className || '');

  return (
    <div className={cn('relative min-w-0', fullWidth ? 'w-full' : 'inline-block')}>
      <button
        ref={triggerRef}
        type="button"
        title={title}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? close() : openPanel())}
        onKeyDown={onKeyDown}
        className={cn(
          'flex items-center justify-between gap-2 text-left cursor-pointer outline-none transition-colors',
          'disabled:opacity-60 disabled:cursor-not-allowed',
          open && 'border-[#0284c7]',
          className
        )}
      >
        {/* Invisible copies of every label reserve the width of the widest option. */}
        <span className="grid min-w-0 flex-1 overflow-hidden">
          {options.map((o, i) => (
            <span
              key={`${o.value}-${i}`}
              aria-hidden="true"
              className="col-start-1 row-start-1 h-0 overflow-hidden whitespace-nowrap invisible"
            >
              {o.label}
            </span>
          ))}
          <span className="col-start-1 row-start-1 truncate">{displayOption?.label ?? ''}</span>
        </span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-200',
            open && 'rotate-180 text-[#0284c7]'
          )}
        />
      </button>

      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={String(value ?? '')}
          onChange={() => undefined}
          className="absolute inset-0 w-full h-full opacity-0 pointer-events-none"
        />
      )}

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              left: position.left,
              top: position.top,
              bottom: position.bottom,
              width: position.width,
              maxHeight: position.maxHeight,
              transformOrigin: position.placement === 'top' ? 'bottom' : 'top',
            }}
            className="z-[100] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl animate-pop"
          >
            {options.map((o, i) => {
              const selected = i === selectedIndex || (selectedIndex < 0 && i === 0);
              return (
                <div
                  key={`${o.value}-${i}`}
                  role="option"
                  data-index={i}
                  aria-selected={selected}
                  aria-disabled={o.disabled}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => !o.disabled && setActiveIndex(i)}
                  onClick={() => choose(i)}
                  className={cn(
                    'flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors',
                    o.disabled
                      ? 'cursor-not-allowed text-slate-300'
                      : 'cursor-pointer text-slate-700',
                    !o.disabled && i === activeIndex && 'bg-slate-100',
                    selected && 'bg-sky-50 font-semibold text-[#0f2d59]'
                  )}
                >
                  <span className="min-w-0 break-words">{o.label || '\u00A0'}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#0284c7]" />}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
