package httpx

import "strings"

// enCatalog holds the English text for every fixed Indonesian message and label the API sends.
var enCatalog = map[string]string{
	// shared
	"Ada isian yang belum benar":         "Some fields need fixing",
	"Silakan login dulu":                 "Please log in first",
	"Terjadi kesalahan di server":        "Something went wrong on the server",
	"tipe datanya salah":                 "wrong data type",
	"JSON tidak valid":                   "invalid JSON",
	"body tidak bisa dibaca":             "the request body can't be read",
	"tanggal harus berformat YYYY-MM-DD": "dates must be YYYY-MM-DD",
	"format tanggal harus YYYY-MM-DD":    "dates must be YYYY-MM-DD",
	"Idempotency-Key terlalu panjang":    "Idempotency-Key is too long",
	"wajib diisi":                        "required",
	"wajib dipilih":                      "pick one",
	"tidak boleh kosong":                 "can't be empty",
	"tidak boleh minus":                  "can't be negative",
	"tidak boleh di masa depan":          "can't be in the future",
	"harus lebih dari 0":                 "must be more than 0",
	"harus object JSON":                  "must be a JSON object",
	"maksimal 40 huruf":                  "40 characters at most",
	"harus 1-31":                         "must be 1-31",
	"harus 1-360":                        "must be 1-360",
	"harus 2-36 bulan":                   "must be 2-36 months",
	"cursor tidak valid":                 "invalid cursor",

	// auth & profile
	"email tidak valid":                                 "invalid email",
	"minimal 8 karakter":                                "at least 8 characters",
	"zona waktu tidak dikenal":                          "unknown time zone",
	"email sudah terdaftar":                             "email is already registered",
	"Email atau password salah":                         "Wrong email or password",
	"Pendaftaran akun baru ditutup":                     "New sign-ups are closed",
	"password hash format tidak dikenal":                "unknown password hash format",
	"tag sudah ada":                                     "tag already exists",
	"Terlalu banyak percobaan. Coba lagi 15 menit lagi": "Too many attempts. Try again in 15 minutes",
	"bahasa harus en atau id":                           "language must be en or id",

	// accounts & transactions
	"jenis akun tidak dikenal":  "unknown account type",
	"nama akun sudah dipakai":   "account name is already used",
	"Akun sudah diarsip":        "The account is already archived",
	"akun sudah diarsip":        "the account is archived",
	"akun tidak ditemukan":      "account not found",
	"akun tujuan harus beda":    "the destination account must be different",
	"kategori sudah diarsip":    "the category is archived",
	"kategori tidak ditemukan":  "category not found",
	"pengeluaran harus minus":   "expenses must be negative",
	"pemasukan harus plus":      "income must be positive",
	"harus expense atau income": "must be expense or income",
	"harus expense atau income (pakai /transfers untuk transfer)":                        "must be expense or income (use /transfers for transfers)",
	"harus expense, income, atau transfer":                                               "must be expense, income or transfer",
	"kind harus expense, income, atau transfer":                                          "kind must be expense, income or transfer",
	"belanja yang dicicil belum bisa dipecah kategorinya":                                "a purchase on instalments can't be split across categories yet",
	"template tidak ditemukan":                                                           "template not found",
	"Transfer, saldo awal, dan koreksi saldo tidak bisa diubah. Hapus lalu catat ulang.": "Transfers, opening balances and balance corrections can't be edited. Delete and record again.",
	"cuma pengeluaran yang bisa masuk Acara":                                             "only expenses can go into an Event",
	"acara tidak ditemukan":                                                              "event not found",
	"tiap bagian harus diisi nominalnya":                                                 "every part needs an amount",
	"ada kategori yang tidak ditemukan":                                                  "a category wasn't found",
	"ada kategori yang sudah diarsip":                                                    "a category is archived",
	"pecah jadi 2 sampai 12 bagian":                                                      "split into 2 to 12 parts",
	"totalnya berubah, ubah juga pecahannya":                                             "the total changed, update the parts too",
	"daftar id tag tidak valid":                                                          "invalid list of tag ids",
	"period harus tanggal YYYY-MM-DD di dalam periodenya":                                "period must be a YYYY-MM-DD date inside the period",

	// card instalments
	"cuma untuk pengeluaran":                        "only for expenses",
	"nominalnya terlalu kecil untuk dicicil":        "the amount is too small for instalments",
	"harus 0 sampai harga belanjanya":               "must be between 0 and the purchase price",
	"cicilan cuma untuk belanja pakai kartu kredit": "instalments are only for credit card purchases",

	// bills
	"pilih kartu kreditnya":                                                    "pick the credit card",
	"harus fixed atau card_statement":                                          "must be fixed or card_statement",
	"harus monthly atau yearly":                                                "must be monthly or yearly",
	"pilih bulannya":                                                           "pick the month",
	"harus akun kartu kredit atau paylater":                                    "must be a credit card or paylater account",
	"isi tanggal cetak tagihan kartunya":                                       "enter the card's statement day",
	"harus kategori pengeluaran":                                               "must be an expense category",
	"harus kurang dari jumlah cicilan":                                         "must be less than the number of instalments",
	"harus akun utang (pinjaman, paylater, atau kartu kredit)":                 "must be a debt account (loan, paylater or credit card)",
	"bayar dari akun lain, bukan dari kartunya sendiri":                        "pay from another account, not from the card itself",
	"bukan tanggal jatuh tempo tagihan ini":                                    "not a due date of this bill",
	"Tagihan tanggal ini sudah ditandai. Batalkan dulu kalau mau mengubahnya.": "This due date is already marked. Undo it first to change it.",
	"harus next_workday, prev_workday, atau none":                              "must be next_workday, prev_workday or none",

	// budget
	"nama rencana sudah dipakai": "plan name is already used",
	"Rencana default tidak bisa diarsip. Jadikan rencana lain default dulu.": "The default plan can't be archived. Make another plan the default first.",
	"hanya kategori pengeluaran":                                 "expense categories only",
	"tag tidak ditemukan":                                        "tag not found",
	"kategori ini sudah dipakai baris lain di rencana yang sama": "this category is already used by another line in the same plan",
	"tag ini sudah dipakai baris lain di rencana yang sama":      "this tag is already used by another line in the same plan",
	"rencana tidak ditemukan":                                    "plan not found",

	// categories
	"grup tidak ditemukan":               "group not found",
	"kategori cuma boleh 2 level":        "categories can only be 2 levels deep",
	"jenis grup beda":                    "the group is a different type",
	"nama kategori sudah ada":            "category name already exists",
	"Kategori sistem tidak bisa diarsip": "System categories can't be archived",
	"Kategori sistem tidak bisa dihapus": "System categories can't be deleted",
	"Grup ini masih punya sub-kategori. Hapus atau arsipkan sub-kategorinya dulu": "This group still has sub-categories. Delete or archive them first",

	// events & goals
	"tidak boleh sebelum tanggal mulai":                                               "can't be before the start date",
	"maksimal 30 baris":                                                               "30 lines at most",
	"tabungan tidak ditemukan":                                                        "goal not found",
	"pilih kategori pengeluaran":                                                      "pick an expense category",
	"tabungan tidak bisa disimpan di akun utang":                                      "savings can't be kept in a debt account",
	"akun tidak bisa diganti selama masih ada dana di tabungan ini":                   "the account can't change while this goal still holds money",
	"harus in atau out":                                                               "must be in or out",
	"pilih akun lain, bukan akun tabungannya sendiri":                                 "pick another account, not the goal's own account",
	"Dana tabungan ini sudah dipakai, jadi alokasi ini tidak bisa dibatalkan.":        "This goal's money has been used, so this allocation can't be undone.",
	"Ini dari pengeluaran Acara. Ubah atau hapus transaksinya kalau mau membatalkan.": "This comes from Event spending. Edit or delete the transaction to undo it.",

	// export & filters
	"tanggal akhir sebelum tanggal awal":                          "the end date is before the start date",
	"harus period atau all":                                       "must be period or all",
	"tag yang sama tidak bisa dipilih dan dikecualikan sekaligus": "the same tag can't be both picked and excluded",
	"filternya masih kosong":                                      "the filter is empty",

	// retirement
	"umur 15 sampai 90":                           "age 15 to 90",
	"umur pensiun 18 sampai 100":                  "retirement age 18 to 100",
	"umur pensiun harus lebih dari umur sekarang": "retirement age must be above your current age",
	"setoran tidak boleh minus":                   "contributions can't be negative",
	"pengeluaran harus lebih dari 0":              "spending must be more than 0",
	"imbal hasil 0 sampai 30%":                    "return 0 to 30%",
	"inflasi 0 sampai 20%":                        "inflation 0 to 20%",

	// templates & rules
	"isi jam mulai dan jam selesai, atau kosongkan keduanya": "enter both start and end time, or leave both empty",
	"jam tidak valid":                                   "invalid time",
	"pilih minimal satu hari":                           "pick at least one day",
	"ada tag yang tidak ditemukan":                      "a tag wasn't found",
	"isi minimal satu syarat, misalnya kata di catatan": "add at least one condition, like a word in the note",
	"harus lebih besar dari nominal minimum":            "must be more than the minimum amount",
	"pilih kategori atau tag yang mau diisi":            "pick a category or tag to fill in",

	// nouns for NotFound
	"Acara": "Event", "Akun": "Account", "Alokasi": "Allocation", "Aturan": "Rule", "Baris anggaran": "Budget line",
	"Data": "Data", "Filter": "Filter", "Kalender": "Calendar", "Kategori": "Category", "Pembayaran": "Payment",
	"Periode": "Period", "Rencana": "Plan", "Tabungan": "Goal", "Tagihan": "Bill", "Template": "Template", "Transaksi": "Transaction",

	// labels and notes written into data
	"pemasukan": "income", "pengeluaran": "expenses",
	"Tanpa kategori":       "No category",
	"Di luar anggaran":     "Outside the budget",
	"Biaya admin transfer": "Transfer fee",
	"Cicilan kartu":        "Card instalment",
	"Sudah terkumpul":      "Already saved",
	" (dilewati)":          " (skipped)",
	", jumlah menyusul":    ", amount to follow",
	"Jumlahnya muncul setelah ada transaksi kartu di statement ini.":    "The amount shows up once there are card transactions in this statement.",
	"Perkiraan dari transaksi kartu sejauh ini; statement belum tutup.": "Estimate from card transactions so far; the statement hasn't closed.",
	"Sudah lewat jatuh tempo dan belum ditandai lunas.":                 "Past due and not marked as paid.",
}

type enRule struct {
	prefix, suffix string
	fn             func(rest string) string
}

var enRules = []enRule{
	{suffix: " tidak ditemukan", fn: func(what string) string { return enWord(what) + " not found" }},
	{prefix: "saldo yang belum dialokasikan di akun ini cuma Rp", fn: func(v string) string { return "this account only has Rp" + v + " not set aside for a goal" }},
	{prefix: "dana di tabungan ini cuma Rp", fn: func(v string) string { return "this goal only holds Rp" + v }},
	{prefix: "minimal Rp", fn: func(rest string) string {
		v, _ := strings.CutSuffix(rest, " (pokok per bulan) dan tidak lebih dari harga belanjanya")
		return "at least Rp" + v + " (principal per month) and no more than the purchase price"
	}},
	{prefix: "jumlah bagian harus sama dengan totalnya, selisih ", fn: func(v string) string { return "the parts must add up to the total, off by " + v }},
	{prefix: "ada kategori yang bukan untuk ", fn: func(k string) string { return "a category isn't for " + enWord(k) }},
	{prefix: "kategori ini bukan untuk ", fn: func(k string) string { return "this category isn't for " + enWord(k) }},
	{suffix: " harus UUID", fn: func(k string) string { return k + " must be a UUID" }},
	{suffix: " harus berformat YYYY-MM-DD", fn: func(k string) string { return k + " must be YYYY-MM-DD" }},
	{suffix: " harus daftar UUID dipisah koma", fn: func(k string) string { return k + " must be a comma-separated list of UUIDs" }},
	{prefix: "Bayar dari ", fn: func(v string) string { return "Pay from " + v }},
	{prefix: "Bayar ", fn: func(v string) string { return "Pay " + v }},
	{prefix: "Bunga ", fn: func(v string) string { return "Interest " + v }},
	{prefix: "Ambil dari ", fn: func(v string) string { return "Taken from " + v }},
	{prefix: "Dipakai untuk ", fn: func(v string) string { return "Used for " + v }},
	{prefix: "Lunas tanggal ", fn: func(v string) string { return "Paid on " + v }},
}

func enWord(s string) string {
	if v, ok := enCatalog[s]; ok {
		return v
	}
	return s
}
