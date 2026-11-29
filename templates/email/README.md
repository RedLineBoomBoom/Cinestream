# Panduan Kustomisasi Email Cinestream di Supabase

Panduan ini menjelaskan cara mengubah nama pengirim dari **"Supabase Auth"** menjadi **"Cinestream"**, serta mengganti email konfirmasi polos menjadi template mewah bertema bioskop Cinestream.

---

## 1. Mengubah Nama Pengirim (*Sender Name*) Menjadi "Cinestream"

Secara default, Supabase mengirim email dengan nama pengirim `Supabase Auth <noreply@mail.app.supabase.io>`.

Untuk mengubah nama pengirim menjadi **Cinestream**:
1. Buka [Supabase Dashboard Project Anda](https://supabase.com/dashboard/project/qcrfkibseewbwcckvduk).
2. Di menu bilah kiri, klik **Authentication** (ikon orang/gembok) ➔ pilih **Email** (atau **SMTP Settings**).
3. Cari bagian **Sender Details**:
   - **Sender Name**: Ubah dari `Supabase Auth` menjadi `Cinestream` (atau `Cinestream Cloud`).
4. Klik **Save Changes**.
*(Mulai saat ini, nama yang muncul di inbox Gmail/Yahoo pengguna adalah **Cinestream**, bukan Supabase).*

> **Catatan (Opsional - Custom Domain):**  
> Jika Anda memiliki domain sendiri dan ingin alamat email pengirimnya menjadi `support@domainanda.com` (bukan `@mail.app.supabase.io`), Anda dapat mengaktifkan **Custom SMTP** di menu yang sama menggunakan layanan gratis seperti **Resend**, **Brevo**, atau **SendGrid**.

---

## 2. Memasang Template Email Konfirmasi Pendaftaran (*Confirm Signup*)

1. Di Supabase Dashboard, buka **Authentication** ➔ **Email Templates**.
2. Pilih tab **Confirm signup**:
   - **Subject**: Ubah menjadi:
     ```text
     🍿 Konfirmasi Akun Cinestream Anda - Aktifkan Streaming Sekarang
     ```
   - **Message body**: Hapus template bawaan Supabase, lalu salin (*copy-paste*) seluruh kode dari file:
     `templates/email/confirm-signup.html`
3. Klik **Save Changes**.

---

## 3. Memasang Template Email Reset Kata Sandi (*Reset Password*)

1. Di menu **Authentication** ➔ **Email Templates**.
2. Pilih tab **Reset Password**:
   - **Subject**: Ubah menjadi:
     ```text
     🔑 Atur Ulang Kata Sandi Akun Cinestream Anda
     ```
   - **Message body**: Salin (*copy-paste*) seluruh kode dari file:
     `templates/email/reset-password.html`
3. Klik **Save Changes**.

---

## 4. Opsi Alternatif: Nonaktifkan Konfirmasi Email (Direct Instant Login)

Jika Anda ingin pengguna **langsung login tanpa perlu membuka kotak masuk email sama sekali**:
1. Buka **Authentication** ➔ **Providers** ➔ klik **Email**.
2. Matikan toggle **"Confirm email"**.
3. Klik **Save Changes**.
*(Dengan cara ini, begitu pengguna selesai mengisi form pendaftaran, akun mereka langsung aktif dan langsung masuk ke aplikasi detik itu juga).*
