extends Control
# Squad Hub (Godot 4.3+). UI dibuat lewat kode. Data dari /api/squad.

const API := "https://portofoliodms.vercel.app/api/squad"
const WIB := 7 * 3600

var kode := ""
var nama := ""
var games: Array = []
var root: VBoxContainer
var info: Label


func _ready() -> void:
	var cfg := ConfigFile.new()
	if cfg.load("user://squad.cfg") == OK:
		kode = str(cfg.get_value("a", "kode", ""))
		nama = str(cfg.get_value("a", "nama", ""))
	var scroll := ScrollContainer.new()
	scroll.set_anchors_preset(Control.PRESET_FULL_RECT)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	add_child(scroll)
	var m := MarginContainer.new()
	m.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for s in ["left", "right", "top", "bottom"]:
		m.add_theme_constant_override("margin_" + s, 16)
	scroll.add_child(m)
	root = VBoxContainer.new()
	root.add_theme_constant_override("separation", 10)
	m.add_child(root)
	if kode != "" and nama != "":
		muat()
	else:
		tampil_login()


func bersih() -> void:
	for c in root.get_children():
		c.queue_free()


func teks(parent: Node, t: String, ukuran := 16, warna := Color.WHITE) -> Label:
	var l := Label.new()
	l.text = t
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", ukuran)
	l.add_theme_color_override("font_color", warna)
	parent.add_child(l)
	return l


func tombol(parent: Node, t: String) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(0, 48)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	parent.add_child(b)
	return b


func isian(hint: String, nilai := "") -> LineEdit:
	var e := LineEdit.new()
	e.placeholder_text = hint
	e.text = nilai
	e.custom_minimum_size = Vector2(0, 44)
	root.add_child(e)
	return e


func fmt(iso: String) -> String:
	var u := Time.get_unix_time_from_datetime_string(iso.substr(0, 19))
	var d := Time.get_datetime_dict_from_unix_time(int(u) + WIB)
	return "%02d/%02d %02d:%02d WIB" % [d.day, d.month, d.hour, d.minute]


# ---------- jaringan ----------
func req(method: int, body: Dictionary, cb: Callable) -> void:
	var h := HTTPRequest.new()
	add_child(h)
	h.request_completed.connect(_selesai.bind(h, cb))
	var hd := ["X-Squad-Code: " + kode, "Content-Type: application/json"]
	var isi := JSON.stringify(body) if method == HTTPClient.METHOD_POST else ""
	if h.request(API, hd, method, isi) != OK:
		h.queue_free()
		cb.call(0, {"error": "Tidak bisa mengirim request"})


func _selesai(_result: int, code: int, _headers: PackedStringArray, data: PackedByteArray, h: HTTPRequest, cb: Callable) -> void:
	h.queue_free()
	var j = JSON.parse_string(data.get_string_from_utf8())
	cb.call(code, j if j is Dictionary else {})


func pesan_error(code: int, j: Dictionary) -> String:
	if code == 429:
		return "Terlalu banyak percobaan, coba lagi setelah 1 menit."
	return str(j.get("error", "Gagal terhubung (%d)" % code))


# ---------- layar ----------
func tampil_login(pesan := "") -> void:
	bersih()
	teks(root, "Squad Hub", 32)
	teks(root, "Masukkan kode grup dan nama panggilanmu.")
	var k := isian("Kode grup", kode)
	k.secret = true
	var n := isian("Nama panggilan", nama)
	if pesan != "":
		teks(root, pesan, 16, Color(1, 0.45, 0.45))
	tombol(root, "Masuk").pressed.connect(_masuk.bind(k, n))


func _masuk(k: LineEdit, n: LineEdit) -> void:
	kode = k.text.strip_edges()
	nama = n.text.strip_edges()
	muat()


func muat() -> void:
	bersih()
	teks(root, "Memuat…")
	req(HTTPClient.METHOD_GET, {}, _setelah_muat)


func _setelah_muat(code: int, j: Dictionary) -> void:
	if code != 200:
		tampil_login(pesan_error(code, j))
		return
	var cfg := ConfigFile.new()
	cfg.set_value("a", "kode", kode)
	cfg.set_value("a", "nama", nama)
	cfg.save("user://squad.cfg")
	games = j.get("games", [])
	tampil_utama(j)


func _aksi(body: Dictionary) -> void:
	body["nama"] = nama
	req(HTTPClient.METHOD_POST, body, _setelah_aksi)


func _setelah_aksi(code: int, j: Dictionary) -> void:
	if code == 200:
		muat()
	elif info:
		info.text = pesan_error(code, j)


func tampil_utama(j: Dictionary) -> void:
	bersih()
	teks(root, "Halo, " + nama, 24)
	var bar := HBoxContainer.new()
	root.add_child(bar)
	tombol(bar, "Muat ulang").pressed.connect(muat)
	tombol(bar, "Keluar").pressed.connect(_keluar)
	info = teks(root, "", 16, Color(1, 0.45, 0.45))

	teks(root, "Buat jadwal mabar", 20)
	var og := OptionButton.new()
	og.custom_minimum_size = Vector2(0, 44)
	for g in games:
		og.add_item(str(g))
	root.add_child(og)
	var w := isian("Waktu WIB, contoh: 2026-12-01 20:00")
	var sl := SpinBox.new()
	sl.min_value = 2
	sl.max_value = 100
	sl.value = 5
	sl.prefix = "Slot: "
	root.add_child(sl)
	var c := isian("Catatan (opsional)")
	tombol(root, "Buat jadwal").pressed.connect(_buat.bind(og, w, sl, c))

	teks(root, "Jadwal", 20)
	var daftar: Array = j.get("jadwal", [])
	if daftar.is_empty():
		teks(root, "Belum ada jadwal.", 16, Color(0.7, 0.7, 0.8))
	for x in daftar:
		kartu(x)

	teks(root, "Profil saya (ID game)", 20)
	var pg := OptionButton.new()
	pg.custom_minimum_size = Vector2(0, 44)
	for g in games:
		pg.add_item(str(g))
	root.add_child(pg)
	var pid := isian("ID game")
	tombol(root, "Simpan ID").pressed.connect(_profil.bind(pg, pid))

	teks(root, "Anggota", 20)
	for a in j.get("anggota", []):
		var baris := PackedStringArray()
		for g in a.ign:
			baris.append("%s: %s" % [g, a.ign[g]])
		teks(root, "%s — %s" % [a.nama, ", ".join(baris)], 14, Color(0.8, 0.8, 0.9))


func kartu(x: Dictionary) -> void:
	var p := PanelContainer.new()
	root.add_child(p)
	var v := VBoxContainer.new()
	p.add_child(v)
	teks(v, str(x.game), 22)
	teks(v, "%s · oleh %s" % [fmt(str(x.waktu)), x.pembuat], 14, Color(0.7, 0.7, 0.8))
	var ikut := PackedStringArray()
	var ragu := PackedStringArray()
	var r: Dictionary = x.get("rsvp", {})
	for n in r:
		if r[n] == "ikut":
			ikut.append(n)
		elif r[n] == "ragu":
			ragu.append(n)
	teks(v, "Ikut %d/%d: %s" % [ikut.size(), int(x.slot), ", ".join(ikut)])
	if ragu.size() > 0:
		teks(v, "Ragu: " + ", ".join(ragu), 14, Color(0.9, 0.8, 0.4))
	if str(x.catatan) != "":
		teks(v, str(x.catatan), 14, Color(0.8, 0.8, 0.9))
	var row := HBoxContainer.new()
	v.add_child(row)
	for st in ["ikut", "ragu", "tidak"]:
		tombol(row, st.capitalize()).pressed.connect(_rsvp.bind(str(x.id), st))


func _rsvp(id: String, st: String) -> void:
	_aksi({"action": "rsvp", "id": id, "status": st})


func _buat(og: OptionButton, w: LineEdit, sl: SpinBox, c: LineEdit) -> void:
	var t := w.text.strip_edges()
	if t.length() != 16:
		info.text = "Format waktu: 2026-12-01 20:00"
		return
	_aksi({
		"action": "jadwal_save",
		"game": og.get_item_text(og.selected),
		"waktu": t.replace(" ", "T") + ":00+07:00",
		"slot": int(sl.value),
		"catatan": c.text,
	})


func _profil(pg: OptionButton, pid: LineEdit) -> void:
	if pid.text.strip_edges() == "":
		info.text = "Isi ID game dulu."
		return
	# Server menimpa seluruh profil; kirim hanya satu game (versi awal).
	_aksi({"action": "anggota_save", "ign": {pg.get_item_text(pg.selected): pid.text.strip_edges()}})


func _keluar() -> void:
	kode = ""
	DirAccess.remove_absolute(ProjectSettings.globalize_path("user://squad.cfg"))
	tampil_login()
