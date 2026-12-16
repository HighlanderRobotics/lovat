import { Text, View } from 'react-native';
import { Button, Dialog, colors, styles } from '../ui';
import type { Person } from '../../lib/api';
import { useDashboard } from '../../lib/navigation/navigation';

export const roleLabels = { ANALYST: 'Analyst', SCOUTING_LEAD: 'Admin' };

export function AccountAvatar({ name, small }: { name: string; small?: boolean }) {
  const size = small ? 32 : 100;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || '?';
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: small ? '#424242' : '#333333',
    borderColor: '#464646', borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={[styles.text, { fontSize: small ? 12 : 40, fontWeight: '500' }]}>{initials}</Text>
  </View>;
}

export function AccountIdentity({ person, team }: { person: Person; team?: number }) {
  const name = person.username ?? person.email;
  return <View style={{ alignItems: 'center', gap: 8 }}>
    <AccountAvatar name={name} />
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 28, fontWeight: '500', textAlign: 'center' }}>{name}</Text>
    {team !== undefined && <Text style={[styles.text, { color: colors.secondary }]}>FRC {team}</Text>}
    {!!person.role && <Text style={styles.text}>{roleLabels[person.role]}</Text>}
  </View>;
}

export function DialogActions({ cancel, action, label, disabled, danger }: {
  cancel: () => void; action: () => void; label: string; disabled?: boolean; danger?: boolean;
}) {
  return <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
    <Button secondary label="Cancel" disabled={disabled} onPress={cancel} />
    <Button danger={danger} label={label} disabled={disabled} onPress={action} />
  </View>;
}

export function LogoutDialog({ close }: { close: () => void }) {
  const { signOut } = useDashboard();
  return <Dialog open title="Log out of Lovat?" close={close}>
    <DialogActions cancel={close} label="Log out" action={signOut} />
  </Dialog>;
}
