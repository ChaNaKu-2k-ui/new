#!/bin/sh
# Cloudflare Pages build script
# Downloads the Supabase JS SDK so it is served from 'self' (bypasses CDN CSP restrictions)
set -e
echo "Downloading Supabase JS SDK..."
curl -sL "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.39.3/dist/umd/supabase.min.js" -o js/supabase.min.js
echo "Done. $(wc -c < js/supabase.min.js) bytes written to js/supabase.min.js"
