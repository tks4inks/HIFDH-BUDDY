#!/bin/sh
# Bundles the browser part of Netlify's sign-in library into one file the site can load. Run after updating @netlify/identity.
set -e
cd "$(dirname "$0")/.."
npx esbuild --bundle --minify --format=esm --platform=browser --legal-comments=inline --outfile=site/vendor/identity.js <<'JS'
export {login,signup,logout,oauthLogin,handleAuthCallback,requestPasswordRecovery,updateUser,getSettings} from '@netlify/identity';
JS
