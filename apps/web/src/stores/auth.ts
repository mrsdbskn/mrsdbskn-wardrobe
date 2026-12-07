import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { UserProfile } from '@atelier/shared';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

export const useAuthStore = defineStore('auth', () => {
  const userId = ref<string>(DEMO_USER_ID);
  const email = ref<string>('atelier@demo.local');
  const isDemoMode = ref<boolean>(!isSupabaseConfigured);
  const initialized = ref(false);
  const profile = ref<UserProfile>({
    id: DEMO_USER_ID,
    display_name: 'Atelier Member',
    preferred_currency: 'CHF',
    preferred_metal_tones: ['silver', 'titanium'],
    style_archetypes: ['minimalist', 'tailored-casual'],
    latitude: 47.3769,
    longitude: 8.5417,
    location_name: 'Zurich, CH',
  });

  const isAuthenticated = computed(() => Boolean(userId.value));

  async function init() {
    if (initialized.value) return;
    if (!supabase) {
      isDemoMode.value = true;
      initialized.value = true;
      return;
    }

    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      userId.value = data.session.user.id;
      email.value = data.session.user.email ?? '';
      isDemoMode.value = false;
      await fetchProfile(data.session.user.id);
    } else {
      isDemoMode.value = true;
    }

    supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        userId.value = session.user.id;
        email.value = session.user.email ?? '';
        isDemoMode.value = false;
        await fetchProfile(session.user.id);
      } else {
        userId.value = DEMO_USER_ID;
        email.value = 'atelier@demo.local';
        isDemoMode.value = true;
      }
    });

    initialized.value = true;
  }

  async function fetchProfile(uid: string) {
    if (!supabase) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (data) {
      profile.value = data as UserProfile;
    }
  }

  async function signInWithOtp(userEmail: string) {
    if (!supabase) return { error: new Error('Supabase is not configured') };
    return await supabase.auth.signInWithOtp({ email: userEmail });
  }

  async function signOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    userId.value = DEMO_USER_ID;
    isDemoMode.value = true;
  }

  return {
    userId,
    email,
    isDemoMode,
    initialized,
    profile,
    isAuthenticated,
    init,
    signInWithOtp,
    signOut,
  };
});
