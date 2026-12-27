// Public browser configuration. Only the Supabase publishable key belongs here.
window.CINNABON_CONFIG = {
  supabaseUrl: "https://whiypymqbxicixccfpoi.supabase.co",
  supabaseKey: "sb_publishable_QUlZ_oKvdj-yXxPXstgAGg_j4s5p9b7"
};
window.cinnabonSupabase = window.supabase.createClient(
  window.CINNABON_CONFIG.supabaseUrl,
  window.CINNABON_CONFIG.supabaseKey
);