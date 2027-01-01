import { useMemo, useState } from 'react';
import { Combobox, Group, InputBase, ScrollArea, Text, useCombobox } from '@mantine/core';
import { Check } from 'lucide-react';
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
  zIndex?: number;
}

export default function PillarCombobox({
  id,
  value,
  options,
  onChange,
  placeholder = 'Go Bites',
  className = 'channel-handle-input',
  disabled = false,
  showLanguageHint = false,
  zIndex,
}: PillarComboboxProps) {
  const [isFiltering, setIsFiltering] = useState(false);

  const combobox = useCombobox({
    onDropdownClose: () => {
      combobox.resetSelectedOption();
      setIsFiltering(false);
    },
  });

  const visibleOptions = useMemo(
    () => filterPillarOptions(options, value, isFiltering),
    [options, value, isFiltering],
  );

  const normalizedValue = value.trim().toLowerCase();

  return (
    <Combobox
      store={combobox}
      withinPortal
      zIndex={zIndex}
      onOptionSubmit={(val) => {
        onChange(val);
        combobox.closeDropdown();
      }}
    >
      <Combobox.Target>
        <InputBase
          id={id}
          size="xs"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          classNames={{ input: className }}
          rightSection={<Combobox.Chevron />}
          rightSectionPointerEvents="none"
          onClick={() => {
            if (!disabled) combobox.openDropdown();
          }}
          onFocus={() => {
            if (!disabled) combobox.openDropdown();
          }}
          onBlur={() => combobox.closeDropdown()}
          onChange={(event) => {
            onChange(event.currentTarget.value);
            setIsFiltering(true);
            combobox.openDropdown();
            combobox.updateSelectedOptionIndex();
          }}
        />
      </Combobox.Target>

      <Combobox.Dropdown data-testid={`${id}-listbox`}>
        <Group justify="space-between" px="xs" py={4}>
          <Text size="xs" c="dimmed" fw={600}>
            {isFiltering && value.trim() ? 'Matching pillars' : 'All pillars'}
          </Text>
          <Text size="xs" c="dimmed" ff="monospace">
            {visibleOptions.length}
          </Text>
        </Group>
        <Combobox.Options>
          <ScrollArea.Autosize mah={240} type="scroll">
            {visibleOptions.length === 0 ? (
              <Combobox.Empty>
                Custom pillar: <strong>{value.trim()}</strong>
              </Combobox.Empty>
            ) : (
              visibleOptions.map((option) => {
                const isSelected = option.trim().toLowerCase() === normalizedValue;
                return (
                  <Combobox.Option value={option} key={option} active={isSelected}>
                    <Group justify="space-between" gap="xs" wrap="nowrap">
                      <Group gap={6} wrap="nowrap">
                        {isSelected && <Check size={13} aria-hidden="true" />}
                        <Text size="sm">{option}</Text>
                      </Group>
                      {showLanguageHint && (
                        <Text size="xs" c="dimmed" ff="monospace">
                          {mapPillarToDiscoveryLanguage(option)}
                        </Text>
                      )}
                    </Group>
                  </Combobox.Option>
                );
              })
            )}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
