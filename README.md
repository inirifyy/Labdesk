# LabDesk — Lab Equipment Management

Proyek latihan pemrograman web untuk mengelola inventaris dan peminjaman alat laboratorium. Dibuat dengan PHP native, MySQL/MariaDB, HTML, CSS, dan JavaScript tanpa framework. Seluruh data awal bersifat simulasi (bukan data inventaris UNM yang sebenarnya).

## Menjalankan di XAMPP (Windows)

1. Ekstrak ZIP, lalu pindahkan folder `LabDesk` ke `C:\xampp\htdocs\LabDesk`. Pastikan `index.html` dan `api.php` berada langsung di dalam folder itu.
2. Jalankan **Apache** dan **MySQL** pada XAMPP Control Panel.
3. Buka `http://localhost/phpmyadmin/`, pilih tab **Import**, pilih file `database.sql`, kemudian tekan **Import/Go**. File membuat database `labdesk` beserta tabel dan data simulasi. Import cukup satu kali.
4. Buka `http://localhost/LabDesk/` di browser. Jangan membuka `index.html` langsung dari File Explorer karena PHP membutuhkan web server.
5. Masuk dengan akun demo lokal:
   - Username: `admin`
   - Password: `Labdesk123!`

Jika port MySQL, username atau password berbeda, sesuaikan konstanta di `config.php`. Untuk Apache yang memakai port selain 80, tambahkan port ke URL, misalnya `http://localhost:8080/LabDesk/`.

## Fitur

- Sign in dan sign out dengan PHP session dan password hash.
- Overview: total alat, jumlah unit tersedia, pinjaman aktif, keterlambatan, dan distribusi kategori.
- Inventory: tambah, lihat, edit, hapus alat, pencarian, serta filter kategori dan stok.
- Loans & returns: catat peminjaman, tanggal jatuh tempo, pengembalian dan riwayat.
- Validasi server: kode alat unik, jumlah positif, tanggal valid, stok mencukupi, serta tidak menghapus alat yang memiliki riwayat peminjaman.
- Tampilan desktop dan mobile.

## Struktur folder

```
LabDesk/
├── index.html          # Halaman login dan workspace
├── api.php             # Endpoint JSON, validasi, autentikasi, operasi database
├── config.php          # Koneksi PDO MySQL
├── database.sql        # Skema dan data simulasi
├── assets/
│   ├── style.css       # Layout dan warna responsif
│   ├── app.js          # Interaksi, form, Fetch API, rendering data
│   └── fonts/          # Font lokal DM Sans & DM Mono (OFL)
└── tests/
    └── smoke_test.py   # Pengujian API opsional untuk database demo
```

## Logika backend untuk dipelajari

Relasi: satu alat (`equipment`) dapat memiliki banyak transaksi (`loans`). Tabel `users` menyimpan akun pengelola.

Stok tersedia = jumlah unit alat − jumlah unit pada pinjaman yang belum dikembalikan (`returned_at IS NULL`).

Alur peminjaman: form di browser → JavaScript mengirim JSON melalui Fetch API → PHP memvalidasi data → PHP memeriksa ketersediaan melalui PDO dan transaksi database → jika cukup, simpan record → kirim respons JSON → perbarui tampilan.

Pengembalian mengisi `returned_at`, bukan menambah stok secara manual. Dengan demikian, riwayat tetap ada dan stok terhitung kembali. Prepared statements membantu mencegah SQL injection. Transaksi dan row lock menjaga agar dua peminjaman tidak mengambil unit yang sama. Password diverifikasi dengan `password_verify()`; token CSRF melindungi permintaan perubahan data.

## Pengujian opsional

Di database demo yang boleh dimodifikasi, jalankan dari folder proyek:

```bash
python tests/smoke_test.py http://localhost/LabDesk/
```

Pengujian membuat satu riwayat pinjaman simulasi tambahan. Jangan jalankan pada database nyata.

## Batasan

Prototype pembelajaran untuk penggunaan lokal: satu peran pengelola, belum ada pendaftaran akun, pengembalian sebagian, autentikasi produksi, atau deployment publik. Jangan gunakan password demo untuk server publik. Untuk portofolio, jelaskan proyek ini sebagai latihan mandiri dengan bantuan AI, lalu pelajari dan coba ubah alur kodenya sendiri sebelum wawancara.
