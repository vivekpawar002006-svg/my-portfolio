/* ============================================================
   SUPABASE CONFIG — connected to the existing project
   anon/publishable key is safe in the browser; RLS protects writes.
   NEVER put a service_role key here.
   ============================================================ */
window.SUPA_CONFIG = {
  url: 'https://kkcqhgllyhlnjcmidvpr.supabase.co',
  anonKey: 'sb_publishable_Wz4lX4k7RWFcRidCAyFQ5g_mxeEkz5z',

  // Supabase Auth user that is allowed to edit the portfolio
  adminEmail: 'vivekpawar002006@gmail.com',

  // Backend API (Render). Public site reads GET /api/content from here.
  // Read-only, public anon key on the server — no secrets.
  // Khaali string '' karne par frontend seedha Supabase se padhega.
  apiBase: 'https://my-portfolio-twgp.onrender.com',

  // This project already has these tables, so use them instead of creating
  // a new portfolio_content table.
  useExistingSchema: true,
  tables: {
    content: 'site_content',
    projects: 'projects',
    skills: 'skills',
    education: 'education',
    tools: 'tools'
  },

  // Photos uploaded from the admin panel
  bucket: 'portfolio'
};
