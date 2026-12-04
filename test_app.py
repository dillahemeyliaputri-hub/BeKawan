import tempfile
import threading
import unittest
from pathlib import Path

import app as m


class AppTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        original = dict(m.FILES)
        self.addCleanup(m.FILES.update, original)
        for name in m.FILES:
            m.FILES[name] = Path(tmp.name) / f"{name}.json"
        m.initialize_files()
        self.c = self.client()
        self.add("mahasiswa", nim="1", nama="A")
        self.add("kendaraan", id_mahasiswa=1, nomor_polisi="D 1")
        self.add("area_parkir", nama_area="X", kapasitas=1)

    def client(self):
        c = m.app.test_client()
        form = {"nama": "T", "email": "t@x.id", "password": "rahasia1"}
        c.post("/register", data=form)
        self.assertEqual(c.post("/login", data=form).status_code, 302)
        return c

    def add(self, entity, **body):
        r = self.c.post(f"/api/{entity}", json=body)
        self.assertEqual(r.status_code, 201, r.json)

    def test_login_required(self):
        self.assertEqual(m.app.test_client().get("/api/mahasiswa").status_code, 401)

    def test_parking_flow(self):
        body = {"nim": "1", "id_kendaraan": 1, "id_area": 1}
        self.assertEqual(self.c.post("/api/parkir/masuk", json=body).status_code, 201)
        self.assertEqual(self.c.post("/api/parkir/masuk", json=body).status_code, 400)
        self.assertEqual(self.c.get("/api/dashboard").json["data"]["terisi"], 1)
        self.assertEqual(self.c.post("/api/parkir/keluar", json={"nim": "1"}).status_code, 200)
        self.assertEqual(self.c.get("/api/dashboard").json["data"]["terisi"], 0)

    def test_bad_input_is_400(self):
        for entity, body in [
            ("area_parkir", {"nama_area": "Y", "kapasitas": "abc"}),
            ("area_parkir", {"nama_area": "Y", "kapasitas": 0}),
            ("area_parkir", {"nama_area": "Y", "kapasitas": float("inf")}),
            ("mahasiswa", [1]),
            ("kendaraan", {"id_mahasiswa": 99, "nomor_polisi": "Z"}),
            ("data_parkir", {"id_kendaraan": 1, "id_area": 1, "waktu_masuk": "<img>"}),
        ]:
            self.assertEqual(self.c.post(f"/api/{entity}", json=body).status_code, 400, body)

    def test_exit_before_entry_is_rejected(self):
        body = {"id_kendaraan": 1, "id_area": 1,
                "waktu_masuk": "2026-01-01T10:00", "waktu_keluar": "2026-01-01T09:00"}
        self.assertEqual(self.c.post("/api/data_parkir", json=body).status_code, 400)

    def test_exit_in_same_minute_as_entry_is_allowed(self):
        # form edit memotong detik, jadi nilai keluar bisa "lebih awal" di menit yang sama
        self.add("data_parkir", id_kendaraan=1, id_area=1,
                 waktu_masuk="2026-01-01T10:00:55", waktu_keluar="2026-01-01T10:00")

    def test_capacity_cannot_drop_below_occupied(self):
        self.c.put("/api/area_parkir/1", json={"kapasitas": 2})
        self.add("kendaraan", id_mahasiswa=1, nomor_polisi="D 2")
        for vehicle in (1, 2):
            self.add("data_parkir", id_kendaraan=vehicle, id_area=1, waktu_masuk="2026-01-01T10:00")
        self.assertEqual(self.c.put("/api/area_parkir/1", json={"kapasitas": 1}).status_code, 400)

    def test_edit_cannot_duplicate_nim(self):
        self.add("mahasiswa", nim="2", nama="B")
        self.assertEqual(self.c.put("/api/mahasiswa/2", json={"nim": "1"}).status_code, 400)
        self.assertEqual(self.c.put("/api/mahasiswa/2", json={"nama": "C"}).status_code, 200)

    def test_referenced_row_cannot_be_deleted(self):
        self.assertEqual(self.c.delete("/api/mahasiswa/1").status_code, 409)
        self.assertEqual(self.c.delete("/api/kendaraan/1").status_code, 200)
        self.assertEqual(self.c.delete("/api/mahasiswa/1").status_code, 200)

    def test_concurrent_writes_are_not_lost(self):
        clients = [self.client() for _ in range(30)]
        threads = [
            threading.Thread(
                target=c.post,
                args=("/api/kendaraan",),
                kwargs={"json": {"id_mahasiswa": 1, "nomor_polisi": str(i)}},
            )
            for i, c in enumerate(clients)
        ]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(len(m.read_data("kendaraan")), 31)

    def test_corrupt_file_is_not_overwritten(self):
        m.FILES["mahasiswa"].write_text("[{", encoding="utf-8")
        self.assertEqual(self.c.post("/api/mahasiswa", json={"nim": "9", "nama": "Z"}).status_code, 500)
        self.assertEqual(m.FILES["mahasiswa"].read_text(encoding="utf-8"), "[{")


if __name__ == "__main__":
    unittest.main()
