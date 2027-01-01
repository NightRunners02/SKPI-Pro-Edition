import type { AuthUser } from '../../../types/skpi';
import { ProfileSettingsPanel } from '../../ProfileSettingsPanel';

interface AdminProfilSectionProps {
  user: AuthUser;
  onProfileUpdated: (updatedUser: AuthUser) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AdminProfilSection({ user, onProfileUpdated, onNotify }: AdminProfilSectionProps) {
  return <ProfileSettingsPanel user={user} onProfileUpdated={onProfileUpdated} onNotify={onNotify} />;
}
