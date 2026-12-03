
from flask import Flask, render_template, request, jsonify, session, redirect, url_for
from pathlib import Path
from datetime import datetime
from threading import RLock
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
import json
import os

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY")

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)

LOCK = RLock()

FILES = {
    "mahasiswa": DATA_DIR / "mahasiswa.json",
    "kendaraan": DATA_DIR / "kendaraan.json",
    "area_parkir": DATA_DIR / "area_parkir.json",
    "data_parkir": DATA_DIR / "data_parkir.json",
    "users": DATA_DIR / "users.json"
}


# =========================
# FUNGSI BACA DAN SIMPAN DATA
# =========================

def read_data(entity):
    path = FILES[entity]

    with LOCK:
        if not path.exists():
            path.write_text("[]", encoding="utf-8")

        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return []


def write_data(entity, data):
    path = FILES[entity]

    with LOCK:
        path.write_text(
            json.dumps(data, indent=4, ensure_ascii=False),
            encoding="utf-8"
        )


def initialize_files():
    defaults = {
        "mahasiswa": [],
        "kendaraan": [],
        "area_parkir": [],
        "data_parkir": [],
        "users": []
    }

    for entity, default in defaults.items():
        if not FILES[entity].exists():
            write_data(entity, default)


def next_id(data):
    return max(
        [item.get("id", 0) for item in data],
        default=0
    ) + 1


def response_error(message, status=400):
    return jsonify({
        "success": False,
        "message": message
    }), status


# =========================
# SESSION LOGIN
# =========================

def login_required_api(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        if "user" not in session:
            return response_error(
                "Silakan login terlebih dahulu",
                401
            )

        return func(*args, **kwargs)

    return wrapper


# =========================
# REGISTER
# =========================

@app.route("/register", methods=["GET", "POST"])
def register():

    if "user" in session:
        return redirect(url_for("index"))

    if request.method == "POST":

        nama = request.form.get("nama", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        if not nama or not email or not password:
            return render_template(
                "register.html",
                error="Semua kolom wajib diisi!"
            )

        if len(password) < 6:
            return render_template(
                "register.html",
                error="Password minimal 6 karakter!"
            )

        users = read_data("users")

        if any(user["email"] == email for user in users):
            return render_template(
                "register.html",
                error="Email sudah terdaftar!"
            )

        user_baru = {
            "id": next_id(users),
            "nama": nama,
            "email": email,
            "password": generate_password_hash(password)
        }

        users.append(user_baru)
        write_data("users", users)

        return redirect(url_for("login"))

    return render_template("register.html")


# =========================
# LOGIN
# =========================

@app.route("/login", methods=["GET", "POST"])
def login():

    if "user" in session:
        return redirect(url_for("index"))

    if request.method == "POST":

        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        users = read_data("users")

        for user in users:

            if (
                user["email"] == email
                and check_password_hash(
                    user["password"],
                    password
                )
            ):

                session.clear()

                session["user"] = {
                    "id": user["id"],
                    "nama": user["nama"],
                    "email": user["email"]
                }

                return redirect(url_for("index"))

        return render_template(
            "login.html",
            error="Email atau password salah!"
        )

    return render_template("login.html")


# =========================
# LOGOUT
# =========================

@app.route("/logout")
def logout():

    session.clear()

    return redirect(url_for("login"))


# =========================
# DASHBOARD
# =========================

@app.route("/")
def index():

    if "user" not in session:
        return redirect(url_for("login"))

    return render_template(
        "index.html",
        user=session["user"]
    )


# =========================
# DATA DASHBOARD
# =========================

def current_occupancy():

    data_parkir = read_data("data_parkir")

    return sum(
        1 for item in data_parkir
        if item.get("status") == "masuk"
    )


def dashboard_data():

    return {
        "total_mahasiswa": len(read_data("mahasiswa")),
        "total_kendaraan": len(read_data("kendaraan")),
        "total_area": len(read_data("area_parkir")),
        "total_parkir": current_occupancy()
    }


@app.route("/api/dashboard")
@login_required_api
def api_dashboard():

    return jsonify(dashboard_data())


# =========================
# CRUD DATA
# =========================

@app.route(
    "/api/<entity>",
    methods=["GET", "POST", "PUT", "DELETE"]
)
@login_required_api
def api_crud(entity):

    if entity not in [
        "mahasiswa",
        "kendaraan",
        "area_parkir",
        "data_parkir"
    ]:
        return response_error(
            "Entity tidak ditemukan",
            404
        )

    data = read_data(entity)

    if request.method == "GET":
        return jsonify(data)

    body = request.get_json(silent=True) or {}

    if request.method == "POST":

        body["id"] = next_id(data)

        data.append(body)

        write_data(entity, data)

        return jsonify(body), 201

    item_id = body.get(
        "id",
        request.args.get("id")
    )

    if item_id is None:
        return response_error("ID wajib diisi")

    try:
        item_id = int(item_id)
    except (ValueError, TypeError):
        return response_error("ID tidak valid")

    index = next(
        (
            i for i, item in enumerate(data)
            if item.get("id") == item_id
        ),
        None
    )

    if index is None:
        return response_error(
            "Data tidak ditemukan",
            404
        )

    if request.method == "PUT":

        body["id"] = item_id

        data[index] = body

        write_data(entity, data)

        return jsonify(body)

    if request.method == "DELETE":

        data.pop(index)

        write_data(entity, data)

        return jsonify({
            "success": True,
            "message": "Data berhasil dihapus"
        })


# =========================
# PARKIR MASUK
# =========================

@app.route("/api/parkir/masuk", methods=["POST"])
@login_required_api
def parkir_masuk():

    body = request.get_json(silent=True) or {}

    data = read_data("data_parkir")

    body["id"] = next_id(data)
    body["status"] = "masuk"

    body["waktu_masuk"] = datetime.now().isoformat(
        timespec="seconds"
    )

    body["waktu_keluar"] = None

    data.append(body)

    write_data("data_parkir", data)

    return jsonify({
        "success": True,
        "message": "Parkir berhasil masuk",
        "data": body
    }), 201


# =========================
# PARKIR KELUAR
# =========================

@app.route("/api/parkir/keluar", methods=["POST"])
@login_required_api
def parkir_keluar():

    body = request.get_json(silent=True) or {}

    parkir_id = body.get("id")

    data = read_data("data_parkir")

    for item in data:

        if (
            item.get("id") == parkir_id
            and item.get("status") == "masuk"
        ):

            item["status"] = "keluar"

            item["waktu_keluar"] = datetime.now().isoformat(
                timespec="seconds"
            )

            write_data("data_parkir", data)

            return jsonify({
                "success": True,
                "message": "Parkir berhasil keluar",
                "data": item
            })

    return response_error(
        "Data parkir aktif tidak ditemukan",
        404
    )


# =========================
# LOOKUP MAHASISWA
# =========================

@app.route("/api/lookup/mahasiswa")
@login_required_api
def lookup_mahasiswa():

    keyword = request.args.get(
        "keyword",
        ""
    ).lower()

    data = read_data("mahasiswa")

    hasil = [
        item for item in data
        if keyword in str(item).lower()
    ]

    return jsonify(hasil)


# =========================
# RIWAYAT PARKIR
# =========================

@app.route("/api/riwayat")
@login_required_api
def riwayat():

    return jsonify(
        read_data("data_parkir")
    )


# =========================
# HEALTH CHECK
# =========================

@app.route("/api/health")
def health():

    return jsonify({
        "status": "ok",
        "message": "ParkirTULT berjalan"
    })


# =========================
# JALANKAN APLIKASI
# =========================

initialize_files()

if __name__ == "__main__":
    app.run(debug=True)
