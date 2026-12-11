/*
 * HARI CAPTURES — Supabase Configuration
 * Connected to your Supabase project.
 */
window.HC_SUPABASE_CONFIG = {
  url: 'https://jnpavpjksptqxnhfcqgw.supabase.co',
  anonKey: 'sb_publishable_SLxDkizcrBtKTjumxCaRVg_NtpPKW55',
  bucket: 'studio-media'
};

window.HC_IS_CONFIGURED = function () {
  var c = window.HC_SUPABASE_CONFIG;
  return Boolean(c && c.url && c.anonKey && c.url.indexOf('supabase') !== -1);
};
