# bukutamu-bulusan

## Pembaruan admin

1. Untuk database yang sudah ada, jalankan [policies.sql](buku-tamu/supabase/policies.sql) di Supabase SQL Editor sebelum memperbarui situs. Skrip dapat dijalankan ulang dan tidak menambahkan data contoh. Untuk instalasi baru, jalankan [schema.sql](buku-tamu/supabase/schema.sql) dahulu, lalu `policies.sql`. Pastikan akun petugas memiliki `profiles.role = 'admin'`.
2. Di **Authentication → URL Configuration → Redirect URLs**, izinkan URL lengkap halaman reset, misalnya `https://domain-anda.id/buku-tamu/password.html?mode=reset`. Sesuaikan dengan direktori tempat `login.html` diterbitkan. Gunakan template email Reset Password yang memuat `{{ .ConfirmationURL }}` dan pastikan pengiriman email Supabase sudah dikonfigurasi.
3. Terbitkan seluruh isi direktori `buku-tamu` termasuk halaman, JavaScript, dan CSS baru. Uji **Lupa password?** dengan akun admin uji. Buka tautan sekali, simpan password baru, lalu coba login. Untuk **Ubah Password** dari menu admin, masukkan password saat ini dan konfirmasi password baru (minimal 8 karakter).

**Sampah** menyimpan data yang dihapus setelah migrasi tanpa batas waktu otomatis. Data tersebut tidak muncul dalam daftar aktif, statistik, laporan, atau ekspor. Pilih **Pulihkan** untuk mengembalikannya. Penghapusan permanen sebelum migrasi memerlukan cadangan.

**Riwayat Aktivitas** menampilkan waktu WIB, admin, tindakan, dan ID kunjungan jika ada. Trigger database mencatat perubahan kunjungan oleh admin. Login, permintaan logout, perubahan password, dan ekspor dilaporkan aplikasi dan dapat terlewat jika koneksi gagal. Untuk audit autentikasi resmi, periksa juga log Supabase Auth. Password dan token tidak disimpan dalam riwayat.

## Pengujian lokal

Jalankan `python3 tests/admin_demo.py` dari akar repositori dengan Playwright Python dan Chromium terpasang. Tes menjalankan server sementara dan browser terisolasi tanpa menghubungi Supabase. Dalam mode demo, pemulihan password mengembalikan akun bawaan di browser tersebut tanpa mengirim email. Riwayat demo dibatasi 500 entri.
