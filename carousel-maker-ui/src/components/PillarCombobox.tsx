import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import {
  filterPillarOptions,
  mapPillarToDiscoveryLanguage,
} from '../utils/insightsHelpers';

export interface PillarComboboxProps {
  id: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  showLanguageHint?: boolean;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

const MENU_MAX_HEIGHT = 260;
const MENU_GAP = 6;
const VIEWPORT_PADDING = 10;

export default function PillarCombobox({
  id,
  value,
  options,
  onChange,
  placeholder = 'Go Bites',
  className = 'channel-handle-input',
  disabled = false,
  showLanguageHint = false,
}: PillarComboboxProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

  const visibleOptions = useMemo(
    () => filterPillarOptions(options, value, isFiltering),
    [options, value, isFiltering],
  );

  const normalizedValue = value.trim().toLowerCase();

  const updatePosition = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_PADDING;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PADDING;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const available = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(MENU_MAX_HEIGHT, available));
    const width = Math.max(rect.width, 220);
    const maxLeft = Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING);
    const left = Math.min(Math.max(VIEWPORT_PADDING, rect.left), maxLeft);
    const top = openUpward
      ? Math.max(VIEWPORT_PADDING, rect.top - MENU_GAP)
      : rect.bottom + MENU_GAP;

    setMenuPos({ top, left, width, maxHeight, openUpward });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, visibleOptions.length, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        (rootRef.current?.contains(target) || menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
      setIsFiltering(false);
      setActiveIndex(-1);
    };

    const handleViewportChange = () => updatePosition();

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, activeIndex]);

  const openAllOptions = () => {
    if (disabled) return;
    setIsFiltering(false);
    setIsOpen(true);
    const selectedIdx = options.findIndex(
      (item) => item.trim().toLowerCase() === normalizedValue,
    );
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
  };

  const closeMenu = () => {
    setIsOpen(false);
    setIsFiltering(false);
    setActiveIndex(-1);
  };

  const selectOption = (option: string) => {
    onChange(option);
    closeMenu();
    inputRef.current?.focus();
  };

  const handleToggle = () => {
    if (disabled) return;
    if (isOpen && !isFiltering) {
      closeMenu();
      return;
    }
    openAllOptions();
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        openAllOptions();
        return;
      }
      if (visibleOptions.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % visibleOptions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        openAllOptions();
        return;
      }
      if (visibleOptions.length === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? visibleOptions.length - 1 : prev - 1));
      return;
    }

    if (event.key === 'Enter' && isOpen && activeIndex >= 0 && activeIndex < visibleOptions.length) {
      event.preventDefault();
      selectOption(visibleOptions[activeIndex]);
      return;
    }

    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      closeMenu();
    }
  };

  const activeOptionId =
    isOpen && activeIndex >= 0 && activeIndex < visibleOptions.length
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  const menu =
    isOpen && menuPos
      ? createPortal(
          <div
            ref={menuRef}
            className={`pillar-combobox-menu${menuPos.openUpward ? ' is-upward' : ''}`}
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
            }}
            data-testid={`${id}-listbox`}
          >
            <div className="pillar-combobox-header">
              <span>{isFiltering && value.trim() ? 'Matching pillars' : 'All pillars'}</span>
              <span className="pillar-combobox-count">{visibleOptions.length}</span>
            </div>
            <ul id={listboxId} role="listbox" aria-label="Pillar suggestions" className="pillar-combobox-list">
              {visibleOptions.length === 0 ? (
                <li className="pillar-combobox-empty">
                  Custom pillar: <strong>{value.trim()}</strong>
                </li>
              ) : (
                visibleOptions.map((option, idx) => {
                  const isSelected = option.trim().toLowerCase() === normalizedValue;
                  const isActive = idx === activeIndex;
                  return (
                    <li key={option} role="presentation">
                      <button
                        ref={(el) => {
                          optionRefs.current[idx] = el;
                        }}
                        id={`${listboxId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`pillar-combobox-option${isSelected ? ' is-selected' : ''}${
                          isActive ? ' is-active' : ''
                        }`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          selectOption(option);
                        }}
                      >
                        <span className="pillar-combobox-option-label">
                          {isSelected ? (
                            <Check size={13} aria-hidden="true" className="pillar-combobox-check" />
                          ) : (
                            <span className="pillar-combobox-check-spacer" aria-hidden="true" />
                          )}
                          <span>{option}</span>
                        </span>
                        {showLanguageHint && (
                          <span className="pillar-combobox-lang">
                            {mapPillarToDiscoveryLanguage(option)}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="pillar-combobox">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={activeOptionId}
        className={`${className} pillar-combobox-input`}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        disabled={disabled}
        onFocus={openAllOptions}
        onClick={() => {
          if (!isOpen) openAllOptions();
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setIsFiltering(true);
          setIsOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          closeMenu();
        }}
      />
      <button
        type="button"
        className={`pillar-combobox-toggle${isOpen ? ' is-open' : ''}`}
        tabIndex={-1}
        disabled={disabled}
        aria-label={isOpen ? 'Hide pillar suggestions' : 'Show all pillar suggestions'}
        onMouseDown={(event) => {
          event.preventDefault();
          handleToggle();
        }}
      >
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {menu}
    </div>
  );
}
