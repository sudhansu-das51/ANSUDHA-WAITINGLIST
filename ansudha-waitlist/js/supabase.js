/**
 * ==============================================================================
 * ANSUDHA — Heritage Waiting List
 * Supabase Backend Service (Vanilla JavaScript)
 * ==============================================================================
 * Handles direct waitlist persistence and duplicate email prevention.
 */

const envKeys = (typeof window !== 'undefined' && window.ANSUDHA_KEYS) || {};
const envIds = (typeof window !== 'undefined' && window.ANSUDHA_IDS) || {};

const SUPABASE_CONFIG = {
  url: envIds.SUPABASE_PROJECT_URL || 'https://zgstuxkrkfmkpgztaidm.supabase.co',
  anonKey: envKeys.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpnc3R1eGtya2Zta3BnenRhaWRtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ3OTY2MzgsImV4cCI6MjExMDM3MjYzOH0.YSRCHMTXW4rVYQCYx69Nn6nM9e_KucBopXsXUWemQyQ',
  tableName: envIds.SUPABASE_TABLE_NAME || 'waitlist_registrations'
};

/**
 * Checks whether Supabase credentials are configured
 */
function isSupabaseConfigured() {
  return (
    SUPABASE_CONFIG.url &&
    SUPABASE_CONFIG.url !== 'YOUR_SUPABASE_URL_HERE' &&
    SUPABASE_CONFIG.anonKey &&
    SUPABASE_CONFIG.anonKey !== 'YOUR_ANON_PUBLIC_KEY_HERE'
  );
}

/**
 * LocalStorage Fallback Store (used only if Supabase is offline/unconfigured)
 */
const LocalWaitlistStore = {
  STORAGE_KEY: 'ansudha_waitlist_local_subscribers',

  getAll() {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  exists({ email }) {
    const list = this.getAll();
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) return false;

    return list.some(item => item.email && item.email.trim().toLowerCase() === cleanEmail);
  },

  add(record) {
    const list = this.getAll();
    list.push({
      ...record,
      id: 'local_' + Date.now(),
      created_at: new Date().toISOString()
    });
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Could not write to localStorage:', e);
    }
  }
};

/**
 * Register a subscriber directly into the ANSUDHA waiting list
 * @param {Object} subscriberData
 * @param {string} subscriberData.fullName
 * @param {string} subscriberData.email
 * @returns {Promise<{success: boolean, isDuplicate?: boolean, error?: string, mode?: string}>}
 */
async function registerSubscriber({ fullName, email }) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const normalizedName = (fullName || '').trim().replace(/\s+/g, ' ');

  if (!normalizedName || normalizedName.length < 2 || !normalizedEmail) {
    return {
      success: false,
      error: "Please enter both a valid full name and email address."
    };
  }

  // Demo fallback if Supabase isn't configured
  if (!isSupabaseConfigured()) {
    await new Promise(resolve => setTimeout(resolve, 450));

    if (LocalWaitlistStore.exists({ email: normalizedEmail })) {
      return {
        success: false,
        isDuplicate: true,
        error: "You are already on our waiting list! We will notify you when we go live."
      };
    }

    LocalWaitlistStore.add({
      full_name: normalizedName,
      email: normalizedEmail
    });

    return {
      success: true,
      mode: 'demo'
    };
  }

  const baseUrl = SUPABASE_CONFIG.url.replace(/\/$/, '');
  const endpoint = `${baseUrl}/rest/v1/${SUPABASE_CONFIG.tableName}`;

  try {
    // 1. Pre-check for existing email so duplicate users get an instant response
    const duplicateCheckUrl = `${endpoint}?select=id&limit=1&email=eq.${encodeURIComponent(normalizedEmail)}`;
    try {
      const checkRes = await fetch(duplicateCheckUrl, {
        headers: {
          'apikey': SUPABASE_CONFIG.anonKey,
          'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
        }
      });
      if (checkRes.ok) {
        const rows = await checkRes.json();
        if (rows && rows.length > 0) {
          return {
            success: false,
            isDuplicate: true,
            error: "You are already on our waiting list! We will notify you when we go live."
          };
        }
      }
    } catch (_) {
      // Fall through to POST which enforces unique constraint
    }

    // 2. Insert new subscriber row
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'apikey': SUPABASE_CONFIG.anonKey,
        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify({
        full_name: normalizedName,
        email: normalizedEmail,
        source: 'web_landing'
      })
    });

    if (response.status === 409) {
      return {
        success: false,
        isDuplicate: true,
        error: "You are already on our waiting list! We will notify you when we go live."
      };
    }

    if (response.status === 201 || response.ok) {
      return {
        success: true,
        mode: 'live'
      };
    }

    let errorData = {};
    try {
      errorData = await response.json();
    } catch (_) {}

    if (
      errorData.code === '23505' ||
      (errorData.message && errorData.message.toLowerCase().includes('unique constraint'))
    ) {
      return {
        success: false,
        isDuplicate: true,
        error: "You are already on our waiting list! We will notify you when we go live."
      };
    }

    return {
      success: false,
      error: errorData.message || `Registration failed with status ${response.status}.`
    };
  } catch (networkError) {
    console.warn('[ANSUDHA] Supabase Network Error:', networkError);
    return {
      success: false,
      error: "Unable to reach the server right now. Please check your internet connection and try again."
    };
  }
}

window.AnsudhaSupabase = {
  config: SUPABASE_CONFIG,
  isConfigured: isSupabaseConfigured,
  register: registerSubscriber
};
