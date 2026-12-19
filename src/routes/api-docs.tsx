import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/api-docs")({
  head: () => ({
    meta: [
      { title: "API Skyechess MX — main catur lewat bot chat" },
      {
        name: "description",
        content:
          "Daftar alamat API Skyechess MX untuk membuat game, bergabung, melangkah, dan mengambil gambar papan dari bot WhatsApp.",
      },
      { property: "og:title", content: "API Skyechess MX" },
      {
        property: "og:description",
        content: "Buat game, melangkah, dan ambil gambar papan catur lewat API.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApiDocs,
});

const ENDPOINTS: { path: string; title: string; note: string }[] = [
  {
    path: "/api/vsai/createGame?mode=easy",
    title: "Buat game melawan bot",
    note: "mode: easy (800), normal (1600), hard (2100), champion (3200). Lawanmu Esdeath AI. Warnamu diacak (lihat warnaKamu); kalau kamu Hitam, bot langsung membuka. Tambahkan &warna=putih atau &warna=hitam untuk memilih sendiri.",
  },
  {
    path: "/api/vsai/move?room=KODE&petak=E2&ke=E4",
    title: "Melangkah melawan bot",
    note: "Balasan berisi langkahmu, langkah balasan bot, dan penilaian keduanya.",
  },
  {
    path: "/api/vsplayer/createGame?name=username",
    title: "Buat room melawan pemain",
    note: "Balasan berisi kode room dan link untuk langsung bergabung. Pembuat room bermain Putih.",
  },
  {
    path: "/api/vsplayer/joinGame?name=username&code=KODE",
    title: "Gabung ke room",
    note: "Pemain kedua bermain Hitam.",
  },
  {
    path: "/api/vsplayer/move?room=KODE&name=username&petak=A7&ke=A8",
    title: "Melangkah melawan pemain",
    note: "name menentukan siapa yang melangkah. Tambahkan promosi=q/r/b/n saat pion naik pangkat (bawaan: menteri).",
  },
  {
    path: "/api/getSession?room=KODE",
    title: "Gambar posisi saat ini",
    note: "Mengembalikan gambar PNG papan lengkap dengan penilaian langkah terakhir. Tambahkan format=json untuk data sesi, atau flip=1 untuk sudut pandang Hitam.",
  },
  {
    path: "/api/vsplayer/resign?room=KODE&name=username",
    title: "Menyerah",
    note: "Untuk game melawan bot gunakan /api/vsai/resign?room=KODE.",
  },
];

function ApiDocs() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <Logo />
      <h1 className="mt-8 text-4xl font-bold">API permainan</h1>
      <p className="mt-3 text-muted-foreground">
        Semua alamat bisa dipanggil dengan GET atau POST dan membalas JSON. Setiap sesi tersimpan,
        jadi pertandingan yang sama bisa dimainkan lewat web maupun bot chat. Saat skakmat, balasan
        menyebut pemenangnya dan sesi berakhir.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Alamat yang sama juga tersedia dengan awalan <code className="text-primary">/api/public/</code>.
      </p>

      <ul className="mt-8 space-y-4">
        {ENDPOINTS.map((e) => (
          <li key={e.path} className="rounded-2xl border border-border bg-card p-4">
            <h2 className="text-lg font-bold">{e.title}</h2>
            <code className="mt-2 block overflow-x-auto rounded-lg bg-secondary px-3 py-2 text-sm text-primary">
              {origin}
              {e.path}
            </code>
            <p className="mt-2 text-sm text-muted-foreground">{e.note}</p>
          </li>
        ))}
      </ul>

      <section className="mt-8 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-lg font-bold">Isi balasan</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <code>room</code>, <code>status</code>, <code>giliran</code>, <code>pemain</code>,{" "}
          <code>langkahTerakhir</code> (dengan <code>rating</code> seperti Brilliant, Tricky, Best
          Move, Blunder), <code>hasil</code> (pemenang saat selesai), <code>gambar</code> (alamat
          gambar papan), dan <code>link</code> (halaman pertandingan).
        </p>
      </section>
    </main>
  );
}
