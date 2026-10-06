import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { boardTheme } from '../constants/theme';
import { BOARD_STYLES, setBoardStyle, useBoardStyle } from '../lib/boardStyle';
import { COUNTRIES, countryName, flagEmoji } from '../lib/countries';
import { AVATAR_COLORS, USERNAME_RULE, updateProfile, validateUsername, type Profile } from '../lib/profile';
import { Icon } from './Icon';
import { Tap } from './Tap';

type Props = {
  profile: Profile | null;
  email?: string;
  online: boolean;
  onBack: () => void;
  onSaved: (profile: Profile) => void;
  onChangePassword: () => void;
};

export function EditProfileScreen({ profile, email, online, onBack, onSaved, onChangePassword }: Props) {
  const [username, setUsername] = useState(profile?.username ?? '');
  const [country, setCountry] = useState<string | null>(profile?.country ?? null);
  const [avatarColor, setAvatarColor] = useState<string>(profile?.avatar_color ?? AVATAR_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boardStyle = useBoardStyle();

  const changed =
    !!profile &&
    (username.trim() !== profile.username ||
      (country ?? null) !== (profile.country ?? null) ||
      avatarColor !== (profile.avatar_color ?? AVATAR_COLORS[0]));

  const countries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q) : COUNTRIES;
  }, [query]);

  async function save() {
    if (!profile) return;
    setError(null);
    setSaved(false);
    const nameChanged = username.trim() !== profile.username;
    if (nameChanged) {
      const problem = validateUsername(username);
      if (problem) {
        setError(problem);
        return;
      }
    }
    if (!online) {
      setError('You’re offline — saving your profile needs internet.');
      return;
    }
    setSaving(true);
    try {
      const patch: { username?: string; country?: string | null; avatar_color?: string | null } = {};
      if (nameChanged) patch.username = username.trim();
      if ((country ?? null) !== (profile.country ?? null)) patch.country = country;
      if (avatarColor !== (profile.avatar_color ?? AVATAR_COLORS[0])) patch.avatar_color = avatarColor;
      const fresh = await updateProfile(profile.id, patch);
      onSaved(fresh);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  const initial = (username.trim() || profile?.username || 'U').charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backButton}>
          <Icon name="chevronLeft" size={18} />
        </Pressable>
        <Text style={styles.title}>Edit profile</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>

        <Text style={styles.label}>Avatar colour</Text>
        <View style={styles.swatchRow}>
          {AVATAR_COLORS.map((color) => (
            <Tap
              key={color}
              onPress={() => setAvatarColor(color)}
              style={[styles.swatch, { backgroundColor: color }, avatarColor === color && styles.swatchActive]}
              accessibilityLabel={`Avatar colour ${color}`}
            >
              {avatarColor === color && <Icon name="crown" size={14} color={boardTheme.dark} filled />}
            </Tap>
          ))}
        </View>

        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={(t) => {
            setUsername(t);
            setSaved(false);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={20}
          placeholder="Username"
          placeholderTextColor="rgba(240,234,214,0.4)"
        />
        <Text style={styles.hint}>{USERNAME_RULE}</Text>

        <Text style={styles.label}>Country</Text>
        <Tap style={styles.pickRow} hoverStyle={styles.rowHover} onPress={() => setPickerOpen(true)}>
          <Text style={styles.pickText}>
            {country ? `${flagEmoji(country)}  ${countryName(country)}` : 'Not set'}
          </Text>
          <Icon name="chevronRight" size={16} />
        </Tap>

        <Text style={styles.label}>Board theme</Text>
        <View style={styles.themeRow}>
          {BOARD_STYLES.map((style) => (
            <Tap
              key={style.id}
              onPress={() => setBoardStyle(style.id)}
              style={[styles.themeCard, boardStyle.id === style.id && styles.themeCardActive]}
              accessibilityLabel={`${style.name} board`}
            >
              <View style={styles.themeBoard}>
                <View style={[styles.themeSq, { backgroundColor: style.light }]} />
                <View style={[styles.themeSq, { backgroundColor: style.dark }]} />
                <View style={[styles.themeSq, { backgroundColor: style.dark }]} />
                <View style={[styles.themeSq, { backgroundColor: style.light }]} />
              </View>
              <Text style={styles.themeName}>{style.name}</Text>
            </Tap>
          ))}
        </View>
        <Text style={styles.hint}>Board theme is saved on this device.</Text>

        {email && (
          <>
            <Text style={styles.label}>Email</Text>
            <Text style={styles.email}>{email}</Text>
          </>
        )}

        <Tap style={[styles.pickRow, { marginTop: 24 }]} hoverStyle={styles.rowHover} onPress={onChangePassword}>
          <Text style={styles.pickText}>Change password</Text>
          <Icon name="chevronRight" size={16} />
        </Tap>

        {error && <Text style={styles.error}>{error}</Text>}
        {saved && !error && <Text style={styles.success}>Saved.</Text>}

        <Tap style={[styles.saveButton, !changed && styles.saveDisabled]} disabled={!changed || saving} onPress={save}>
          {saving ? <ActivityIndicator color={boardTheme.dark} /> : <Text style={styles.saveText}>Save changes</Text>}
        </Tap>
      </ScrollView>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose your country</Text>
              <Pressable onPress={() => setPickerOpen(false)} hitSlop={10}>
                <Icon name="close" size={18} />
              </Pressable>
            </View>
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search"
              placeholderTextColor="rgba(240,234,214,0.4)"
              autoCapitalize="none"
              autoCorrect={false}
            />
            <FlatList
              data={countries}
              keyExtractor={(c) => c.code}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <Pressable
                  style={styles.countryRow}
                  onPress={() => {
                    setCountry(null);
                    setPickerOpen(false);
                    setSaved(false);
                  }}
                >
                  <Text style={styles.countryName}>Not set</Text>
                </Pressable>
              }
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.countryRow, country === item.code && styles.countryRowActive]}
                  onPress={() => {
                    setCountry(item.code);
                    setPickerOpen(false);
                    setQuery('');
                    setSaved(false);
                  }}
                >
                  <Text style={styles.flag}>{flagEmoji(item.code)}</Text>
                  <Text style={styles.countryName}>{item.name}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  backButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(240, 234, 214, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: boardTheme.light, fontSize: 21, fontWeight: '800' },
  scroll: { paddingBottom: 32 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: 8,
  },
  avatarText: { color: boardTheme.dark, fontWeight: '800', fontSize: 30 },
  label: {
    color: boardTheme.light,
    opacity: 0.55,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 8,
  },
  swatchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  swatchActive: { borderColor: boardTheme.light },
  input: {
    width: '100%',
    backgroundColor: 'rgba(240,234,214,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(240,234,214,0.18)',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: boardTheme.light,
    fontSize: 15,
  },
  hint: { color: boardTheme.light, opacity: 0.45, fontSize: 12, marginTop: 6 },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: boardTheme.surface,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  rowHover: { backgroundColor: '#2A2550' },
  pickText: { color: boardTheme.light, fontWeight: '700', fontSize: 15 },
  themeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeCard: {
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: 'rgba(240, 234, 214, 0.05)',
  },
  themeCardActive: { borderColor: boardTheme.selected },
  themeBoard: { width: 44, height: 44, flexDirection: 'row', flexWrap: 'wrap', borderRadius: 6, overflow: 'hidden' },
  themeSq: { width: 22, height: 22 },
  themeName: { color: boardTheme.light, fontSize: 11, fontWeight: '700' },
  email: { color: boardTheme.light, opacity: 0.75, fontSize: 14 },
  error: { color: boardTheme.legalCaptureRing, fontSize: 13, marginTop: 16 },
  success: { color: '#7FB069', fontSize: 13, fontWeight: '700', marginTop: 16 },
  saveButton: {
    backgroundColor: boardTheme.selected,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 20,
  },
  saveDisabled: { opacity: 0.45 },
  saveText: { color: boardTheme.dark, fontWeight: '800', fontSize: 16 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10, 8, 24, 0.7)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '80%',
    backgroundColor: boardTheme.background,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: boardTheme.surfaceBorder,
    padding: 16,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { color: boardTheme.light, fontSize: 17, fontWeight: '800' },
  countryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10 },
  countryRowActive: { backgroundColor: 'rgba(217, 164, 65, 0.18)' },
  flag: { fontSize: 20 },
  countryName: { color: boardTheme.light, fontSize: 15, fontWeight: '600' },
});
