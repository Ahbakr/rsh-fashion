# R&SH setup
1. GitHub repo > Settings > Secrets and variables > Actions > Variables: add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
2. Settings > Pages > Source: GitHub Actions.
3. Push to main. The site deploys automatically.
Never store secret keys (sb_secret_...) in this repo.
