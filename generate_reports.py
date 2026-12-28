import csv
import random
import uuid
from datetime import datetime, timedelta, timezone

TOTAL_ROWS = 100_000
OUTPUT_FILE = "reports_100k.csv"

START_DT = datetime(2025, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
END_DT = datetime(2026, 12, 28, 13, 59, 59, tzinfo=timezone.utc)

USERS = [
    ("83c409d0-a385-474c-9a43-829703c2f7bd", 0.24),
    ("96c992f6-fb0b-4b53-8064-1af9adb02874", 0.19),
    ("71b11e17-d105-4f09-927b-48a33cfc866a", 0.15),
    ("2ca1073f-fc55-48bf-98ad-5ea09d4dc1ed", 0.14),
    ("10e4df1a-84b2-44d9-a04c-b2220c44bbd7", 0.17),
    ("4e812a91-fc18-4ca3-94ed-864224a8de1f", 0.11),
]

LOCATIONS = {
    1: {
        "name": "GKB 1",
        "kind": "gkb",
        "weight": 0.18,
        "rooms": [
            "Ruang 101", "Ruang 104", "Ruang 202", "Ruang 207", "Ruang 211",
            "Ruang 303", "Ruang 308", "Ruang 312", "Ruang 401", "Ruang 406",
            "Ruang 410", "Ruang 412",
        ],
        "common": [
            "Koridor Lantai 2", "Koridor Lantai 3", "Koridor Lantai 4",
            "Tangga Barat", "Tangga Timur", "Lobi Utama",
        ],
        "sanitasi": [
            "Toilet Pria Lantai 1", "Toilet Wanita Lantai 1",
            "Toilet Pria Lantai 2", "Toilet Wanita Lantai 2",
            "Toilet Pria Lantai 3", "Toilet Wanita Lantai 3",
            "Wastafel Koridor Lantai 2", "Toilet Lantai 4",
        ],
        "cat_weights": [0.18, 0.19, 0.18, 0.12, 0.11, 0.11, 0.11],
    },
    2: {
        "name": "GKB 2",
        "kind": "gkb",
        "weight": 0.16,
        "rooms": [
            "Ruang 201", "Ruang 205", "Ruang 209", "Ruang 302", "Ruang 306",
            "Ruang 310", "Ruang 404", "Ruang 408", "Area ICT", "Ruang Sidang",
        ],
        "common": [
            "Koridor Lantai 2", "Koridor Lantai 3", "Koridor Lantai 4",
            "Lobi Depan", "Tangga Timur", "Selasar Selatan",
        ],
        "sanitasi": [
            "Toilet Pria Lantai 1", "Toilet Wanita Lantai 1",
            "Toilet Pria Lantai 2", "Toilet Wanita Lantai 2",
            "Toilet Pria Lantai 3", "Toilet Wanita Lantai 3",
            "Wastafel Dekat Area ICT",
        ],
        "cat_weights": [0.17, 0.18, 0.19, 0.11, 0.10, 0.13, 0.12],
    },
    3: {
        "name": "GKB 3",
        "kind": "gkb",
        "weight": 0.16,
        "rooms": [
            "Ruang 203", "Ruang 304", "Ruang 309", "Ruang 402", "Ruang 407",
            "Ruang 411", "Ruang 502", "Ruang 506", "Ruang 601", "Ruang 605",
        ],
        "common": [
            "Koridor Lantai 3", "Koridor Lantai 4", "Koridor Lantai 5",
            "Area Lift Lantai 4", "Lobi Lantai 1", "Tangga Darurat",
        ],
        "sanitasi": [
            "Toilet Pria Lantai 2", "Toilet Wanita Lantai 2",
            "Toilet Pria Lantai 3", "Toilet Wanita Lantai 3",
            "Toilet Pria Lantai 4", "Toilet Wanita Lantai 5",
            "Wastafel Lantai 3",
        ],
        "cat_weights": [0.16, 0.16, 0.21, 0.11, 0.12, 0.11, 0.13],
    },
    4: {
        "name": "GKB 4",
        "kind": "gkb",
        "weight": 0.16,
        "rooms": [
            "Ruang 102", "Ruang 108", "Ruang 204", "Ruang 210", "Ruang 301",
            "Ruang 307", "Ruang 403", "Ruang 409", "Ruang 503", "Auditorium",
        ],
        "common": [
            "Koridor Lantai 2", "Koridor Lantai 3", "Koridor Lantai 4",
            "Lobi Utama", "Selasar Selatan", "Area Tangga Tengah",
        ],
        "sanitasi": [
            "Toilet Pria Lantai 1", "Toilet Wanita Lantai 1",
            "Toilet Pria Lantai 2", "Toilet Wanita Lantai 3",
            "Toilet Pria Lantai 4", "Toilet Wanita Lantai 4",
            "Wastafel Dekat Auditorium",
        ],
        "cat_weights": [0.17, 0.15, 0.22, 0.12, 0.11, 0.11, 0.12],
    },
    5: {
        "name": "Lab Informatika",
        "kind": "lab",
        "weight": 0.14,
        "rooms": [
            "Lab A", "Lab B", "Lab C", "Lab D", "Lab E", "Lab F",
            "Ruang Server", "Ruang Asisten",
        ],
        "common": [
            "Lorong Lab", "Area Praktikum Barat", "Lobi Lab",
        ],
        "sanitasi": [
            "Toilet Pria Lab", "Toilet Wanita Lab", "Wastafel Lorong Lab",
        ],
        "cat_weights": [0.16, 0.08, 0.16, 0.04, 0.05, 0.30, 0.21],
    },
    6: {
        "name": "Perpustakaan",
        "kind": "perpus",
        "weight": 0.08,
        "rooms": [
            "Ruang Baca Lantai 1", "Ruang Baca Lantai 2", "Ruang Baca Lantai 3",
            "Ruang Diskusi Kelompok", "Area Katalog Komputer", "Ruang Referensi",
            "Sayap Barat Lantai 2", "Sayap Timur Lantai 3",
        ],
        "common": [
            "Lobi Utama", "Koridor Rak Koleksi", "Area Loker",
        ],
        "sanitasi": [
            "Toilet Pria Lantai 1", "Toilet Wanita Lantai 1",
            "Toilet Pria Lantai 2", "Toilet Wanita Lantai 2",
            "Wastafel Lantai 1",
        ],
        "cat_weights": [0.15, 0.18, 0.20, 0.09, 0.08, 0.10, 0.20],
    },
    7: {
        "name": "Masjid KH. M. Bedjo Dahlan",
        "kind": "masjid",
        "weight": 0.06,
        "rooms": [
            "Area Shalat Utama Lantai 1", "Balkon Lantai 2", "Ruang Takmir",
        ],
        "common": [
            "Serambi Depan", "Selasar Timur", "Selasar Barat", "Area Rak Sepatu",
        ],
        "sanitasi": [
            "Tempat Wudhu Pria", "Tempat Wudhu Wanita",
            "Toilet Jamaah Pria", "Toilet Jamaah Wanita",
            "Saluran Pembuangan Wudhu",
        ],
        "cat_weights": [0.20, 0.07, 0.20, 0.29, 0.14, 0.06, 0.04],
    },
    8: {
        "name": "Dome UMM",
        "kind": "dome",
        "weight": 0.06,
        "rooms": [
            "Tribun Barat", "Tribun Timur", "Tribun Utara", "Tribun Selatan",
            "Panggung Utama", "Backstage", "Ruang Panitia", "Ruang Sound System",
        ],
        "common": [
            "Lobby Utama", "Koridor Luar", "Pintu Masuk Utama",
        ],
        "sanitasi": [
            "Toilet Pria Lantai Dasar", "Toilet Wanita Lantai Dasar",
            "Toilet Belakang Panggung", "Wastafel Lobby Utama",
        ],
        "cat_weights": [0.21, 0.16, 0.17, 0.14, 0.17, 0.10, 0.05],
    },
}

BASE_TEMPLATES = {
    1: [
        ("Lampu mati", "Lampu di area ini mati total sejak kemarin sehingga penerangan kurang maksimal.", ["rendah", "sedang", "tinggi"], [0.15, 0.60, 0.25], False),
        ("Lampu berkedip terus", "Salah satu lampu LED terus berkedip dan bikin mata cepat lelah.", ["rendah", "sedang"], [0.45, 0.55], False),
        ("Stop kontak longgar", "Stop kontak sudah longgar dan colokan gampang terlepas sendiri saat dipakai.", ["sedang", "tinggi"], [0.65, 0.35], True),
        ("Stop kontak tidak ada arus", "Sudah dites pakai beberapa charger tapi tetap tidak mengalirkan listrik.", ["rendah", "sedang"], [0.35, 0.65], True),
        ("Kabel terkelupas", "Ada isolasi kabel yang mulai terkelupas dan rawan kesetrum kalau tersenggol.", ["tinggi", "sedang"], [0.80, 0.20], False),
        ("Saklar lampu macet", "Saklar terasa keras dan harus ditekan berkali-kali baru lampu mau menyala.", ["rendah", "sedang"], [0.50, 0.50], False),
        ("Colokan bau hangus", "Sempat tercium bau gosong tipis dari stop kontak waktu dipakai beberapa perangkat.", ["tinggi"], [1.0], True),
        ("Cover stop kontak pecah", "Penutup plastik stop kontak retak dan lepas sehingga bagian dalamnya agak terbuka.", ["sedang", "tinggi"], [0.50, 0.50], False),
        ("Lampu redup", "Cahaya lampu sudah sangat redup dan bikin pandangan kurang jelas menjelang sore.", ["rendah", "sedang"], [0.55, 0.45], False),
        ("MCB sering turun", "Listrik di area ini tiba-tiba jepret beberapa kali saat beban sedang ramai.", ["tinggi", "sedang"], [0.65, 0.35], True),
    ],
    2: {
        "gkb": [
            ("Kursi kuliah patah", "Salah satu kaki kursi patah dan tidak aman diduduki, sudah dipinggirkan sementara.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Meja belajar goyang", "Meja terasa tidak stabil karena baut penyangga di bagian bawah sudah kendor.", ["rendah", "sedang"], [0.55, 0.45], True),
            ("Alas tulis kursi copot", "Papan lipat buat menulis di kursi kuliah lepas dari engselnya sehingga susah dipakai mencatat.", ["rendah", "sedang"], [0.65, 0.35], True),
            ("Sandaran kursi retak", "Bagian sandaran plastik retak cukup panjang dan terasa tajam kalau bersandar.", ["sedang", "rendah"], [0.65, 0.35], True),
            ("Meja dosen terkelupas", "Lapisan permukaan meja bagian depan sudah terkelupas dan sudutnya agak tajam.", ["rendah", "sedang"], [0.75, 0.25], True),
            ("Papan tulis goyang", "Dudukan papan tulis kurang kencang sehingga agak bergetar saat dipakai menulis.", ["rendah", "sedang"], [0.55, 0.45], True),
            ("Pintu lemari lepas", "Engsel pintu lemari penyimpanan rusak sehingga pintunya miring dan rawan jatuh.", ["sedang", "rendah"], [0.60, 0.40], True),
            ("Kursi rusak menumpuk", "Ada beberapa kursi rusak yang belum diangkut dan mulai memakan tempat.", ["rendah"], [1.0], False),
        ],
        "lab": [
            ("Kursi lab rusak", "Hidrolik kursi turun sendiri waktu diduduki dan sudah tidak nyaman dipakai praktikum.", ["rendah", "sedang"], [0.55, 0.45], True),
            ("Meja komputer goyang", "Meja barisan tengah goyang karena kaki penopangnya kurang rata atau bautnya kendor.", ["rendah", "sedang"], [0.60, 0.40], True),
            ("Laci meja macet", "Laci meja tidak bisa ditutup rapat karena rel di sisi kiri bengkok.", ["rendah"], [1.0], True),
            ("Roda kursi lepas", "Salah satu roda kursi putar copot sehingga tidak aman dipakai bergerak.", ["sedang", "rendah"], [0.60, 0.40], True),
            ("Pintu lemari alat rusak", "Engsel pintu lemari penyimpanan alat lab patah dan susah dikunci rapat.", ["sedang", "rendah"], [0.55, 0.45], True),
        ],
        "perpus": [
            ("Kursi baca goyang", "Kaki kursi kayu sudah longgar dan bunyi berderit setiap kali digeser.", ["rendah", "sedang"], [0.70, 0.30], True),
            ("Meja baca terkelupas", "Lapisan HPL di tepi meja baca mengelupas dan agak tajam kena lengan.", ["rendah"], [1.0], True),
            ("Rak buku miring", "Salah satu rak buku terlihat agak miring karena penyangga bawahnya longgar.", ["tinggi", "sedang"], [0.50, 0.50], True),
            ("Loker penitipan macet", "Pintu loker tidak bisa terkunci rapat dan gagangnya agak bengkok.", ["rendah", "sedang"], [0.65, 0.35], True),
            ("Meja diskusi retak", "Permukaan meja ruang diskusi retak di bagian tengah dan perlu diperbaiki.", ["rendah", "sedang"], [0.60, 0.40], True),
        ],
        "masjid": [
            ("Rak sepatu patah", "Salah satu tiang rak sepatu patah sehingga tidak kuat menahan banyak alas kaki.", ["rendah", "sedang"], [0.65, 0.35], False),
            ("Lemari mukena rusak", "Engsel pintu lemari penyimpanan perlengkapan shalat lepas dan susah ditutup.", ["rendah"], [1.0], True),
            ("Meja lipat pengajian goyang", "Pengunci kaki meja lipat sudah kendor sehingga miring saat dipakai.", ["rendah", "sedang"], [0.70, 0.30], True),
            ("Kursi takmir patah", "Sandaran kursi di ruangan ini retak dan tidak layak dipakai.", ["rendah"], [1.0], True),
            ("Kotak amal kendor", "Engsel tutup dan gembok pengaman terlihat kendor sehingga perlu dirapikan.", ["sedang", "tinggi"], [0.60, 0.40], False),
        ],
        "dome": [
            ("Kursi tribun patah", "Ada kursi penonton di deretan tengah yang pecah bagian dudukannya.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Kursi tribun lepas baut", "Baut dudukan kursi sudah kendor dan berbunyi keras saat diduduki.", ["rendah", "sedang"], [0.65, 0.35], True),
            ("Meja panitia goyang", "Meja lipat panjang yang biasa dipakai acara kakinya kurang stabil.", ["rendah", "sedang"], [0.70, 0.30], True),
            ("Lemari perlengkapan macet", "Pintu lemari penyimpanan di ruangan ini susah dibuka karena relnya macet.", ["rendah"], [1.0], True),
            ("Pagar pembatas kursi kendor", "Bagian pegangan pembatas di area tribun agak goyang saat disentuh.", ["sedang", "tinggi"], [0.55, 0.45], True),
        ],
    },
    3: [
        ("AC tidak dingin", "AC sudah dinyalakan di suhu rendah tapi udara yang keluar cuma angin biasa.", ["sedang", "tinggi"], [0.70, 0.30], True),
        ("AC bocor menetes air", "Unit indoor AC meneteskan air ke lantai dan bikin area di bawahnya licin.", ["sedang", "tinggi"], [0.55, 0.45], True),
        ("AC mati total", "AC tidak merespons sama sekali saat dinyalakan pakai remote maupun tombol manual.", ["sedang", "tinggi"], [0.50, 0.50], True),
        ("Suara AC berisik", "Muncul bunyi getaran keras dari unit AC saat kipas menyala kencang.", ["rendah", "sedang"], [0.45, 0.55], True),
        ("Kipas angin mati", "Saklar kipas angin sudah diputar maksimal tapi baling-baling tetap diam.", ["sedang", "rendah"], [0.65, 0.35], False),
        ("Remote AC hilang", "Remote AC tidak ada di tempat biasanya sehingga suhu tidak bisa diatur.", ["rendah"], [1.0], True),
        ("AC bau apek", "Udara yang keluar dari AC berbau lembap dan kurang sedap begitu dinyalakan.", ["rendah", "sedang"], [0.60, 0.40], True),
        ("Sirip AC patah", "Arah hembusan udara tidak bisa diatur karena sirip pengarahnya patah.", ["rendah"], [1.0], True),
        ("Kipas angin goyang", "Poros kipas goyang cukup kencang dan terdengar suara berderit saat menyala.", ["sedang", "tinggi"], [0.65, 0.35], False),
        ("Ruangan terasa pengap", "Pendingin ruangan kurang terasa dingin terutama saat area sedang ramai.", ["sedang", "rendah"], [0.70, 0.30], True),
    ],
    4: [
        ("Keran air patah", "Tuas keran patah sehingga air tidak bisa ditutup rapat dan terus mengalir.", ["sedang", "tinggi"], [0.45, 0.55], False),
        ("Wastafel tersumbat", "Air di wastafel menggenang lama dan tidak mau turun ke pembuangan.", ["sedang", "rendah"], [0.75, 0.25], False),
        ("Toilet mampet", "Saluran kloset tersumbat dan air hampir meluap waktu disiram.", ["tinggi", "sedang"], [0.65, 0.35], False),
        ("Pipa bawah bocor", "Ada rembesan air cukup deras dari sambungan pipa hingga membasahi lantai.", ["tinggi", "sedang"], [0.60, 0.40], False),
        ("Jet shower rusak", "Semprotan air tidak keluar normal dan selangnya bocor saat keran dibuka.", ["sedang", "rendah"], [0.70, 0.30], False),
        ("Air tidak mengalir", "Seluruh keran di area ini tidak mengeluarkan air sejak pagi tadi.", ["tinggi"], [1.0], False),
        ("Saluran lantai bau", "Muncul bau tidak sedap dari lubang drainase lantai terutama saat siang hari.", ["rendah", "sedang"], [0.55, 0.45], False),
        ("Flush toilet macet", "Tombol flush nyangkut ke dalam dan tidak mau kembali normal setelah ditekan.", ["sedang", "rendah"], [0.65, 0.35], False),
        ("Pintu bilik susah dikunci", "Grendel pintu sudah longgar dan tidak bisa dikunci rapat dari dalam.", ["rendah", "sedang"], [0.50, 0.50], False),
        ("Genangan air di lantai", "Lantai selalu basah dan licin akibat rembesan di sekitar area keran.", ["sedang", "tinggi"], [0.60, 0.40], False),
    ],
    5: [
        ("Keramik lantai pecah", "Ada beberapa ubin lantai yang retak dan terangkat sehingga rawan bikin tersandung.", ["sedang", "tinggi"], [0.60, 0.40], False),
        ("Plafon rembes", "Muncul noda lembap dan tetesan air dari plafon setiap kali hujan deras turun.", ["sedang", "tinggi"], [0.50, 0.50], False),
        ("Tembok retak", "Terlihat retakan memanjang di dinding dan lapisan catnya mulai rontok.", ["sedang", "tinggi"], [0.60, 0.40], False),
        ("Gagang pintu rusak", "Handle pintu agak kendor dan sering susah diputar saat membuka dari luar.", ["rendah", "sedang"], [0.40, 0.60], True),
        ("Jendela tidak bisa dikunci", "Pengait jendela patah sehingga tidak bisa ditutup rapat saat angin kencang.", ["sedang", "rendah"], [0.70, 0.30], True),
        ("Plafon jebol sebagian", "Salah satu panel plafon tampak turun dan sebagian bahannya lepas ke bawah.", ["tinggi"], [1.0], False),
        ("Cat dinding mengelupas", "Permukaan cat tembok mengelupas lebar akibat kelembapan di sudut dinding.", ["rendah"], [1.0], False),
        ("Kaca jendela retak", "Terdapat retakan di sudut kaca jendela yang khawatir makin melebar.", ["sedang", "tinggi"], [0.55, 0.45], True),
        ("Engsel pintu turun", "Pintu terasa berat dibuka dan menyeret lantai karena posisi engsel miring.", ["rendah", "sedang"], [0.65, 0.35], True),
        ("List besi menonjol", "Ada potongan besi pelapis pinggiran yang mencuat dan berisiko melukai tangan.", ["tinggi", "sedang"], [0.75, 0.25], False),
    ],
    6: {
        "gkb": [
            ("Proyektor tidak ada sinyal", "Sudah coba colok HDMI dari beberapa laptop tapi layar tetap no signal.", ["sedang", "tinggi"], [0.65, 0.35], True),
            ("Gambar proyektor buram", "Tampilan proyektor redup dan warnanya kekuningan meski fokus sudah diputar.", ["rendah", "sedang"], [0.45, 0.55], True),
            ("Kabel HDMI rusak", "Kabel HDMI harus digoyang dulu supaya gambar mau muncul ke layar.", ["sedang", "rendah"], [0.70, 0.30], True),
            ("Speaker ruangan mati", "Audio tidak keluar sama sekali padahal volume laptop sudah maksimal.", ["sedang", "rendah"], [0.65, 0.35], True),
            ("Layar proyektor macet", "Layar gulung nyangkut saat ditarik turun dan susah digulung kembali.", ["rendah", "sedang"], [0.60, 0.40], True),
            ("Mic kelas tidak bunyi", "Mikrofon sudah diganti baterai baru tapi suara tetap tidak masuk ke speaker.", ["sedang"], [1.0], True),
            ("Port LAN dosen mati", "Kabel LAN di meja depan sudah terpasang tapi indikator jaringan tidak menyala.", ["sedang", "tinggi"], [0.65, 0.35], True),
        ],
        "lab": [
            ("PC tidak mau booting", "Unit komputer menyala sebentar lalu mati lagi dan gagal masuk ke OS.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Monitor bergaris", "Layar monitor menampilkan garis vertikal sehingga teks kode susah dibaca.", ["sedang", "rendah"], [0.65, 0.35], True),
            ("Monitor lab retak", "Sudut layar monitor tampak retak tipis walaupun masih bisa menyala.", ["tinggi", "sedang"], [0.55, 0.45], True),
            ("Keyboard beberapa tombol mati", "Ada beberapa tombol utama di keyboard yang tidak merespons saat ditekan.", ["rendah", "sedang"], [0.75, 0.25], True),
            ("Mouse tidak terdeteksi", "Mouse optik sudah pindah port USB tapi kursor tetap tidak bergerak.", ["rendah"], [1.0], True),
            ("PSU PC mati", "Satu unit komputer tidak ada respons listrik meski kabel power sudah dicek.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Port LAN tidak konek", "Klip RJ45 patah dan koneksi kabel jaringan sering putus sendiri.", ["sedang", "tinggi"], [0.65, 0.35], True),
            ("Proyektor lab buram", "Tampilan proyektor kurang fokus sehingga kode yang didemokan susah terbaca.", ["sedang", "rendah"], [0.60, 0.40], True),
        ],
        "perpus": [
            ("PC katalog hang", "Komputer pencarian buku macet di layar login dan tidak merespons input.", ["sedang", "rendah"], [0.60, 0.40], True),
            ("Barcode scanner rusak", "Alat scan kartu atau buku gagal membaca barcode meski lampunya menyala.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Monitor katalog berkedip", "Layar komputer katalog terus berkedip dan bikin tulisan sulit dilihat.", ["rendah", "sedang"], [0.65, 0.35], True),
            ("Keyboard katalog rusak", "Beberapa tombol huruf macet sehingga susah dipakai mencari judul buku.", ["rendah"], [1.0], True),
            ("Proyektor ruang diskusi mati", "Unit proyektor tidak mau menyala saat ditekan tombol power.", ["sedang", "rendah"], [0.65, 0.35], True),
        ],
        "masjid": [
            ("Mic wireless kresek", "Suara mikrofon sering putus-putus dan kresek waktu dipakai kajian.", ["sedang", "tinggi"], [0.60, 0.40], True),
            ("Speaker dalam berdengung", "Output audio dari sound system mengeluarkan dengung cukup keras.", ["sedang"], [1.0], True),
            ("Speaker luar mati", "Pengeras suara sisi luar tidak berbunyi saat waktu shalat tiba.", ["tinggi", "sedang"], [0.70, 0.30], False),
            ("Jam digital jadwal error", "Tampilan jam digital masjid loncat dan jadwal shalatnya jadi tidak akurat.", ["sedang", "rendah"], [0.60, 0.40], True),
            ("Kabel mic putus", "Kabel mikrofon di mimbar agak kendor dan sering kehilangan suara.", ["sedang"], [1.0], True),
        ],
        "dome": [
            ("Mic wireless kresek", "Suara mikrofon panggung sering putus dan kresek saat dipakai acara.", ["sedang", "tinggi"], [0.65, 0.35], True),
            ("Speaker utama berdengung", "Output sound system sisi panggung mengeluarkan bunyi dengung kencang.", ["sedang", "tinggi"], [0.55, 0.45], True),
            ("Proyektor panggung mati", "Layar visual utama tiba-tiba mati dan indikator lampunya berkedip merah.", ["tinggi", "sedang"], [0.70, 0.30], True),
            ("Kabel HDMI panggung rusak", "Sinyal dari operator sering putus-putus saat kabel sedikit bergerak.", ["sedang"], [1.0], True),
            ("Lampu sorot tidak menyala", "Salah satu lampu sorot bagian atas mati total saat pengecekan acara.", ["sedang", "rendah"], [0.60, 0.40], True),
            ("Mixer audio bermasalah", "Salah satu channel di panel mixer tidak mengeluarkan suara sama sekali.", ["tinggi", "sedang"], [0.60, 0.40], True),
        ],
    },
    7: [
        ("WiFi tidak bisa connect", "Perangkat terus gagal autentikasi saat mencoba masuk ke jaringan WiFi kampus.", ["sedang", "tinggi"], [0.70, 0.30], False),
        ("Koneksi WiFi lambat", "Kecepatan download dan akses portal akademik sangat pelan di jam ramai.", ["rendah", "sedang"], [0.40, 0.60], False),
        ("WiFi sering putus nyambung", "Sinyal terlihat penuh tapi koneksi terputus sendiri tiap beberapa menit.", ["sedang", "tinggi"], [0.75, 0.25], False),
        ("Sinyal WiFi lemah", "Dari titik ini sinyal cuma dapat satu bar dan sering hilang total.", ["rendah", "sedang"], [0.55, 0.45], False),
        ("No internet access", "Status tersambung ke SSID kampus tapi tidak bisa membuka situs apa pun.", ["sedang", "tinggi"], [0.55, 0.45], False),
        ("Access point mati", "Lampu indikator perangkat access point di langit-langit padam sepenuhnya.", ["tinggi", "sedang"], [0.65, 0.35], False),
        ("SSID tidak muncul", "Jaringan WiFi gedung ini hilang dari daftar WiFi sejak pagi.", ["tinggi", "sedang"], [0.55, 0.45], False),
        ("Ping tinggi dan RTO", "Koneksi sering request timed out saat dipakai meeting online atau submit tugas.", ["sedang"], [1.0], False),
        ("Tidak dapat IP address", "HP dan laptop mentok di obtaining IP address lalu gagal tersambung.", ["sedang", "tinggi"], [0.65, 0.35], False),
        ("WiFi drop saat hujan", "Setiap cuaca mendung atau hujan lebat koneksi internet langsung turun drastis.", ["rendah", "sedang"], [0.50, 0.50], False),
    ],
}

GENERAL_NOTES = [
    "",
    "",
    "",
    " Sudah kejadian sejak kemarin.",
    " Cukup mengganggu aktivitas hari ini.",
    " Mohon segera dicek teknisi.",
    " Terlihat makin parah beberapa hari terakhir.",
    " Sempat dilaporkan ke petugas tapi belum tertangani.",
    " Semoga bisa segera diperbaiki sebelum jadwal berikutnya.",
    " Masalahnya sudah berlangsung beberapa hari.",
    " Kalau bisa ditangani minggu ini.",
]

SAFETY_NOTES = [
    " Khawatir makin bahaya kalau dibiarkan lama.",
    " Perlu dicek segera supaya tidak ada kejadian yang tidak diinginkan.",
]

MONTH_WEIGHTS = {
    1: 0.72, 2: 0.80, 3: 1.08, 4: 1.05, 5: 1.12, 6: 0.98,
    7: 0.65, 8: 0.78, 9: 1.15, 10: 1.18, 11: 1.15, 12: 1.02,
}

HOUR_WIB_WEIGHTS = [
    0.04, 0.02, 0.02, 0.02, 0.03, 0.06,
    0.22, 0.75, 1.25, 1.45, 1.40, 1.10,
    1.15, 1.40, 1.35, 1.20, 0.95, 0.65,
    0.50, 0.45, 0.38, 0.25, 0.14, 0.07,
]

SAFETY_TITLES = {
    "Kabel terkelupas",
    "Colokan bau hangus",
    "Cover stop kontak pecah",
    "MCB sering turun",
    "Kursi kuliah patah",
    "Kursi tribun patah",
    "Rak buku miring",
    "Pipa bawah bocor",
    "Genangan air di lantai",
    "Keramik lantai pecah",
    "Plafon jebol sebagian",
    "Kaca jendela retak",
    "List besi menonjol",
    "AC bocor menetes air",
    "Kipas angin goyang",
}

user_ids = [u[0] for u in USERS]
user_weights = [u[1] for u in USERS]
loc_ids = list(LOCATIONS.keys())
loc_weights = [LOCATIONS[k]["weight"] for k in loc_ids]
cat_ids = [1, 2, 3, 4, 5, 6, 7]

def build_weighted_days():
    days = []
    weights = []
    cur = datetime(2025, 1, 1, tzinfo=timezone.utc)
    end_day = datetime(2026, 12, 28, tzinfo=timezone.utc)
    while cur <= end_day:
        w = MONTH_WEIGHTS[cur.month]
        if cur.weekday() >= 5:
            w *= 0.38
        if cur == end_day:
            w *= 0.55
        days.append(cur)
        weights.append(w)
        cur += timedelta(days=1)
    return days, weights

def random_created_at(days, day_weights):
    while True:
        day = random.choices(days, weights=day_weights, k=1)[0]
        hour_wib = random.choices(range(24), weights=HOUR_WIB_WEIGHTS, k=1)[0]
        minute = random.randint(0, 59)
        second = random.randint(0, 59)
        micro = random.randint(0, 999999)
        dt_wib = day + timedelta(hours=hour_wib, minutes=minute, seconds=second, microseconds=micro)
        dt_utc = dt_wib - timedelta(hours=7)
        if START_DT <= dt_utc <= END_DT:
            return dt_utc

def pick_status(age_days):
    if age_days <= 3:
        return random.choices(["pending", "in_progress", "resolved", "rejected"], weights=[0.62, 0.28, 0.06, 0.04], k=1)[0]
    if age_days <= 14:
        return random.choices(["pending", "in_progress", "resolved", "rejected"], weights=[0.35, 0.36, 0.22, 0.07], k=1)[0]
    if age_days <= 45:
        return random.choices(["pending", "in_progress", "resolved", "rejected"], weights=[0.12, 0.22, 0.56, 0.10], k=1)[0]
    if age_days <= 120:
        return random.choices(["pending", "in_progress", "resolved", "rejected"], weights=[0.05, 0.10, 0.73, 0.12], k=1)[0]
    return random.choices(["pending", "in_progress", "resolved", "rejected"], weights=[0.02, 0.04, 0.81, 0.13], k=1)[0]

def compute_updated_at(created_at, status, priority):
    max_delta_sec = int((END_DT - created_at).total_seconds())
    if max_delta_sec <= 60:
        return created_at
    if status == "pending":
        if random.random() < 0.80:
            return created_at
        delta = random.randint(120, min(max_delta_sec, 7200))
    elif status == "in_progress":
        low = 1800
        high = 4 * 86400
        delta = random.randint(60, max_delta_sec) if max_delta_sec <= low else random.randint(low, min(max_delta_sec, high))
    elif status == "rejected":
        low = 1800
        high = 3 * 86400
        delta = random.randint(60, max_delta_sec) if max_delta_sec <= low else random.randint(low, min(max_delta_sec, high))
    else:
        if priority == "tinggi":
            low, high = 3600, 4 * 86400
        elif priority == "sedang":
            low, high = 7200, 10 * 86400
        else:
            low, high = 10800, 18 * 86400
        delta = random.randint(60, max_delta_sec) if max_delta_sec <= low else random.randint(low, min(max_delta_sec, high))
    updated = created_at + timedelta(seconds=delta, microseconds=random.randint(0, 999999))
    return min(updated, END_DT)

def maybe_lowercase(text):
    if len(text) >= 2 and text[0].isupper() and text[1].islower():
        if text.startswith("WiFi "):
            return "wifi " + text[5:]
        return text[0].lower() + text[1:]
    return text

def fmt_ts(dt):
    return dt.strftime("%Y-%m-%d %H:%M:%S.%f+00")

def generate_csv():
    days, day_weights = build_weighted_days()
    with open(OUTPUT_FILE, mode="w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow([
            "id", "user_id", "title", "description",
            "category_id", "location_id", "status", "priority",
            "created_at", "updated_at",
        ])
        for _ in range(TOTAL_ROWS):
            loc_id = random.choices(loc_ids, weights=loc_weights, k=1)[0]
            loc = LOCATIONS[loc_id]
            cat_id = random.choices(cat_ids, weights=loc["cat_weights"], k=1)[0]

            tpl_group = BASE_TEMPLATES[cat_id]
            templates = tpl_group[loc["kind"]] if isinstance(tpl_group, dict) else tpl_group

            base_title, base_desc, prio_choices, prio_weights, room_only = random.choice(templates)
            if cat_id == 4:
                spot = random.choice(loc["sanitasi"])
            elif room_only:
                spot = random.choice(loc["rooms"])
            else:
                spot = random.choice(loc["rooms"] + loc["common"])

            style = random.random()
            if style < 0.45:
                title = f"{base_title} di {spot}"
                desc = base_desc
            elif style < 0.65:
                title = f"{base_title} ({spot})"
                desc = base_desc
            else:
                title = base_title
                desc = f"Di {spot} ({loc['name']}), {maybe_lowercase(base_desc)}"

            if random.random() < 0.18:
                title = maybe_lowercase(title)

            notes_pool = GENERAL_NOTES + (SAFETY_NOTES if base_title in SAFETY_TITLES else [])
            note = random.choice(notes_pool)
            if note:
                desc = desc + note

            priority = random.choices(prio_choices, weights=prio_weights, k=1)[0]
            created_at = random_created_at(days, day_weights)
            age_days = (END_DT - created_at).days
            status = pick_status(age_days)
            updated_at = compute_updated_at(created_at, status, priority)

            writer.writerow([
                str(uuid.uuid4()),
                random.choices(user_ids, weights=user_weights, k=1)[0],
                title,
                desc,
                cat_id,
                loc_id,
                status,
                priority,
                fmt_ts(created_at),
                fmt_ts(updated_at),
            ])

if __name__ == "__main__":
    generate_csv()
