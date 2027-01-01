import type { AuthUser } from '../../../types/skpi';
import { ProfileSettingsPanel } from '../../ProfileSettingsPanel';

interface ProfilSayaSectionProps {
  user: AuthUser;
  onProfileUpdated: (updatedUser: AuthUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ProfilSayaSection({ user, onProfileUpdated, onNotify }: ProfilSayaSectionProps) {
  return <ProfileSettingsPanel user={user} onProfileUpdated={onProfileUpdated} onNotify={onNotify} />;
}
