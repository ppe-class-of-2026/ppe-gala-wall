# PPE Meet Gala 2026 – Live Photo Wall (Supabase + GitHub Pages)

1. Supabase: สร้างโปรเจกต์ → SQL Editor รัน `supabase/schema.sql` → สร้าง user แอดมิน → ปิด sign-up → คัดลอก Project URL และ anon key
2. GitHub: สร้าง repo แบบ Public (ห้ามตั้งชื่อ `<user>.github.io`) → อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ (รวม `.github`)
3. Settings → Pages → Source = **GitHub Actions**
4. Settings → Secrets and variables → Actions → ใส่ `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL` (= https://USERNAME.github.io/REPO)
5. แท็บ Actions → รอ Deploy เขียว → เปิด https://USERNAME.github.io/REPO/upload

รันในเครื่อง: `npm install` → คัดลอก `.env.example` เป็น `.env` → `npm run dev`
ห้ามใส่ `service_role` key ในโปรเจกต์นี้
