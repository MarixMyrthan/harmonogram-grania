import { supabase } from './supabase'
export async function logoutFromCalendar(scope: 'global' | 'local' = 'global') {
  try {
    const { error } = await supabase.auth.signOut({ scope })
    if (error) window.alert('Nie udało się wylogować. Spróbuj ponownie.')
  } catch { window.alert('Nie udało się wylogować. Spróbuj ponownie.') }
}
