import React, { useMemo, useState } from 'react';
import { currentShortcutKey, workspaceShortcutKeys, workspaceShortcuts, type WorkspaceShortcut } from '@cwos/ui';
import { Select } from 'antd';

const MODIFIER = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) ? 'Option' : 'Alt';
const labelFor = (key: string) => `${MODIFIER}+Shift+${key}`;

/**
 * Chooses the key for one command. The page shows one of these for every command, so the full list, which names the
 * command that already uses each key, is worked out only while this one is open.
 */
export const ShortcutKeySelect = React.memo(function ShortcutKeySelect({ command, value, onChoose }: {
  command: WorkspaceShortcut;
  value: string;
  onChoose: (command: WorkspaceShortcut, key: (typeof workspaceShortcutKeys)[number] | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = useMemo(() => {
    if (!open) return [{ value, label: value ? labelFor(value) : 'Disabled' }];
    const owners = new Map((Object.keys(workspaceShortcuts) as WorkspaceShortcut[]).filter((other) => other !== command).map((other) => [currentShortcutKey(other), other]));
    return [
      { value: '', label: 'Disabled' },
      ...workspaceShortcutKeys.map((key) => {
        const owner = owners.get(key);
        return { value: key as string, label: `${labelFor(key)}${owner ? ` (used by ${workspaceShortcuts[owner].label})` : ''}`, disabled: Boolean(owner) };
      })
    ];
  }, [open, value, command]);
  return (
    <Select id={`shortcut-${command}`} style={{ minWidth: 120 }} popupMatchSelectWidth={false} value={value} open={open} onOpenChange={setOpen} options={options}
      onChange={(next: string) => onChoose(command, workspaceShortcutKeys.find((key) => key === next) ?? null)} />
  );
});
