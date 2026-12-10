import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import {
  PRESET_GROUPS,
  describeTimeControl,
  formatTimeControl,
  parseCustom,
  sameTimeControl,
  toMs,
  type ClockRule,
  type TimeControl,
} from '../lib/timeControls';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { makeStyles, useTheme } from '../lib/theme';

type Props = {
  value: TimeControl;
  onChange: (tc: TimeControl) => void;
  /** Start collapsed to a single summary row (used where space is tight). */
  collapsible?: boolean;
};

function label(tc: TimeControl): string {
  const { timeControlMs, incrementMs, delayMs } = toMs(tc);
  return formatTimeControl(timeControlMs, incrementMs, delayMs);
}

export function TimeControlPicker({ value, onChange, collapsible = false }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [expanded, setExpanded] = useState(!collapsible);
  const [customOpen, setCustomOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const [customIncrement, setCustomIncrement] = useState('');
  const [customRule, setCustomRule] = useState<ClockRule>('increment');
  const [customError, setCustomError] = useState<string | null>(null);

  const isPreset = PRESET_GROUPS.some((g) => g.options.some((o) => sameTimeControl(o, value)));
  const { timeControlMs, incrementMs, delayMs } = toMs(value);

  function applyCustom() {
    const parsed = parseCustom(customMinutes, customIncrement, customRule);
    if (!parsed.ok) {
      setCustomError(parsed.error);
      return;
    }
    setCustomError(null);
    onChange(parsed.value);
  }

  return (
    <View style={styles.wrap}>
      <Tap
        style={styles.summary}
        onPress={() => collapsible && setExpanded((v) => !v)}
        disabled={!collapsible}
        hitSlop={6}
      >
        <View style={styles.summaryIcon}>
          <Icon name="clock" color={colors.accentText} size={16} />
        </View>
        <View style={styles.summaryText}>
          <Text style={styles.summaryLabel}>Time control</Text>
          <Text style={styles.summaryValue}>{describeTimeControl(timeControlMs, incrementMs, delayMs)}</Text>
        </View>
        {collapsible && <Text style={styles.changeText}>{expanded ? 'Done' : 'Change'}</Text>}
      </Tap>
      {delayMs > 0 && (
        <Text style={styles.noteText}>
          {Math.round(delayMs / 1000)} s delay: your clock waits {Math.round(delayMs / 1000)} s at the start of each turn, then runs.
        </Text>
      )}

      {expanded && (
        <View style={styles.body}>
          {PRESET_GROUPS.map((group) => (
            <View key={group.category} style={styles.group}>
              <Text style={styles.groupLabel}>{group.category}</Text>
              <View style={styles.chipRow}>
                {group.options.map((option) => {
                  const active = sameTimeControl(option, value);
                  return (
                    <Tap
                      key={label(option)}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        setCustomOpen(false);
                        onChange(option);
                      }}
                      hitSlop={{ top: 4, bottom: 4 }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: active }}
                      aria-checked={active}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label(option)}</Text>
                    </Tap>
                  );
                })}
              </View>
            </View>
          ))}

          <View style={styles.group}>
            <Text style={styles.groupLabel}>Custom</Text>
            <View style={styles.chipRow}>
              <Tap
                style={[styles.chip, (customOpen || !isPreset) && styles.chipActive]}
                onPress={() => setCustomOpen((v) => !v)}
                hitSlop={{ top: 4, bottom: 4 }}
                accessibilityRole="radio"
                accessibilityState={{ checked: customOpen || !isPreset }}
                aria-checked={customOpen || !isPreset}
              >
                <Text style={[styles.chipText, (customOpen || !isPreset) && styles.chipTextActive]}>
                  {!isPreset ? label(value) : 'Custom…'}
                </Text>
              </Tap>
            </View>

            {customOpen && (
              <View style={styles.ruleRow}>
                {(['increment', 'delay'] as ClockRule[]).map((r) => (
                  <Tap
                    key={r}
                    style={[styles.ruleChip, customRule === r && styles.chipActive]}
                    onPress={() => {
                      setCustomRule(r);
                      setCustomError(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: customRule === r }}
                    aria-checked={customRule === r}
                  >
                    <Text style={[styles.chipText, customRule === r && styles.chipTextActive]}>
                      {r === 'increment' ? 'Increment' : 'Delay'}
                    </Text>
                  </Tap>
                ))}
              </View>
            )}
            {customOpen && (
              <View style={styles.customRow}>
                <View style={styles.customField}>
                  <Text style={styles.customLabel}>Minutes</Text>
                  <TextInput
                    style={styles.customInput}
                    value={customMinutes}
                    onChangeText={setCustomMinutes}
                    placeholder="e.g. 7"
                    placeholderTextColor={colors.inkText(0.35)}
                    keyboardType="decimal-pad"
                    maxLength={5}
                  />
                </View>
                <View style={styles.customField}>
                  <Text style={styles.customLabel}>{customRule === 'delay' ? 'Delay (s)' : 'Increment (s)'}</Text>
                  <TextInput
                    style={styles.customInput}
                    value={customIncrement}
                    onChangeText={setCustomIncrement}
                    placeholder="e.g. 3"
                    placeholderTextColor={colors.inkText(0.35)}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                </View>
                <Tap style={styles.applyButton} onPress={applyCustom}>
                  <Text style={styles.applyText}>Set</Text>
                </Tap>
              </View>
            )}
            {customError && customOpen && <Text style={styles.errorText}>{customError}</Text>}
          </View>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.gold(0.14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: { flex: 1 },
  summaryLabel: {
    color: colors.inkText(0.5),
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  summaryValue: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
  changeText: { color: colors.accentText, fontWeight: '800', fontSize: 13 },
  body: { marginTop: 14, gap: 12 },
  group: { gap: 8 },
  groupLabel: {
    color: colors.inkText(0.5),
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.ink(0.08),
    borderWidth: 1,
    borderColor: colors.ink(0.14),
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minWidth: 64,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  chipTextActive: { color: colors.onAccent, fontWeight: '800' },
  noteText: { color: colors.inkText(0.6), fontSize: 12, marginTop: 8 },
  ruleRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  ruleChip: {
    backgroundColor: colors.ink(0.08),
    borderWidth: 1,
    borderColor: colors.ink(0.14),
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
  },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 4 },
  customField: { flex: 1 },
  customLabel: { color: colors.inkText(0.5), fontSize: 11, marginBottom: 4 },
  customInput: {
    backgroundColor: colors.dl(colors.ink(0.08), '#FFFFFF'),
    borderWidth: 1,
    borderColor: colors.ink(0.18),
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  applyButton: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  applyText: { color: colors.onAccent, fontWeight: '800' },
  errorText: { color: boardTheme.legalCaptureRing, fontSize: 12, marginTop: 6 },
}));
