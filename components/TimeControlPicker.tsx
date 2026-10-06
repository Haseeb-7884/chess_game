import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import {
  PRESET_GROUPS,
  describeTimeControl,
  formatTimeControl,
  parseCustom,
  sameTimeControl,
  toMs,
  type TimeControl,
} from '../lib/timeControls';
import { Icon } from './Icon';

type Props = {
  value: TimeControl;
  onChange: (tc: TimeControl) => void;
  /** Start collapsed to a single summary row (used where space is tight). */
  collapsible?: boolean;
};

function label(tc: TimeControl): string {
  const { timeControlMs, incrementMs } = toMs(tc);
  return formatTimeControl(timeControlMs, incrementMs);
}

export function TimeControlPicker({ value, onChange, collapsible = false }: Props) {
  const [expanded, setExpanded] = useState(!collapsible);
  const [customOpen, setCustomOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const [customIncrement, setCustomIncrement] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const isPreset = PRESET_GROUPS.some((g) => g.options.some((o) => sameTimeControl(o, value)));
  const { timeControlMs, incrementMs } = toMs(value);

  function applyCustom() {
    const parsed = parseCustom(customMinutes, customIncrement);
    if (!parsed.ok) {
      setCustomError(parsed.error);
      return;
    }
    setCustomError(null);
    onChange(parsed.value);
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.summary}
        onPress={() => collapsible && setExpanded((v) => !v)}
        disabled={!collapsible}
        hitSlop={6}
      >
        <View style={styles.summaryIcon}>
          <Icon name="clock" color={boardTheme.selected} size={16} />
        </View>
        <View style={styles.summaryText}>
          <Text style={styles.summaryLabel}>Time control</Text>
          <Text style={styles.summaryValue}>{describeTimeControl(timeControlMs, incrementMs)}</Text>
        </View>
        {collapsible && <Text style={styles.changeText}>{expanded ? 'Done' : 'Change'}</Text>}
      </Pressable>

      {expanded && (
        <View style={styles.body}>
          {PRESET_GROUPS.map((group) => (
            <View key={group.category} style={styles.group}>
              <Text style={styles.groupLabel}>{group.category}</Text>
              <View style={styles.chipRow}>
                {group.options.map((option) => {
                  const active = sameTimeControl(option, value);
                  return (
                    <Pressable
                      key={label(option)}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setCustomOpen(false);
                        onChange(option);
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label(option)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}

          <View style={styles.group}>
            <Text style={styles.groupLabel}>Custom</Text>
            <View style={styles.chipRow}>
              <Pressable
                style={[styles.chip, (customOpen || !isPreset) && styles.chipActive]}
                onPress={() => setCustomOpen((v) => !v)}
              >
                <Text style={[styles.chipText, (customOpen || !isPreset) && styles.chipTextActive]}>
                  {!isPreset ? label(value) : 'Custom…'}
                </Text>
              </Pressable>
            </View>

            {customOpen && (
              <View style={styles.customRow}>
                <View style={styles.customField}>
                  <Text style={styles.customLabel}>Minutes</Text>
                  <TextInput
                    style={styles.customInput}
                    value={customMinutes}
                    onChangeText={setCustomMinutes}
                    placeholder="e.g. 7"
                    placeholderTextColor="rgba(240,234,214,0.35)"
                    keyboardType="decimal-pad"
                    maxLength={5}
                  />
                </View>
                <View style={styles.customField}>
                  <Text style={styles.customLabel}>Increment (s)</Text>
                  <TextInput
                    style={styles.customInput}
                    value={customIncrement}
                    onChangeText={setCustomIncrement}
                    placeholder="e.g. 3"
                    placeholderTextColor="rgba(240,234,214,0.35)"
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                </View>
                <Pressable style={styles.applyButton} onPress={applyCustom}>
                  <Text style={styles.applyText}>Set</Text>
                </Pressable>
              </View>
            )}
            {customError && customOpen && <Text style={styles.errorText}>{customError}</Text>}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 18,
    padding: 14,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(217, 164, 65, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1 },
  summaryLabel: {
    color: boardTheme.light,
    opacity: 0.5,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryValue: { color: boardTheme.light, fontSize: 16, fontWeight: '800', marginTop: 2 },
  changeText: { color: boardTheme.selected, fontWeight: '800', fontSize: 13 },
  body: { marginTop: 14, gap: 12 },
  group: { gap: 8 },
  groupLabel: {
    color: boardTheme.light,
    opacity: 0.5,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: 'rgba(240,234,214,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(240,234,214,0.14)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minWidth: 64,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: boardTheme.selected, borderColor: boardTheme.selected },
  chipText: { color: boardTheme.light, fontWeight: '700', fontSize: 14 },
  chipTextActive: { color: boardTheme.dark, fontWeight: '800' },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 4 },
  customField: { flex: 1 },
  customLabel: { color: boardTheme.light, opacity: 0.5, fontSize: 11, marginBottom: 4 },
  customInput: {
    backgroundColor: 'rgba(240,234,214,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(240,234,214,0.18)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: boardTheme.light,
    fontSize: 15,
  },
  applyButton: {
    backgroundColor: boardTheme.selected,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  applyText: { color: boardTheme.dark, fontWeight: '800' },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 12, marginTop: 6 },
});
