# Skyechess Arena

Buatkan website berjudul Skyechess MX

- Web memiliki 2 option (Melawan Bot/Melawan Pemain)

- Melawan Bot otomatis melawan bot (Tapi ada pilihan mode lagi Easy bot Elo 800, Normal bot Elo 1600, Hard bot Elo 2100, Champion bot elo 3200).

- Melawan Pemain wajib isi nama, bisa join atau create game dan mendapat kode create.

- Otomatis ada rating AI kayak briliant move atau blunder move

- Web Catur dinamis lengkap tanpa kaku, bisa premove.

- Web memiliki APi untuk bermain. contoh

api/vsai/createGame?mode=easy

api/vsplayer/createGame?name=username (nanti APi nya kasih kode room sama link langsung join)

api/vsplayer/joinGame?name=username&code=kodeUndangan room

api/getSession?room=sesi room itu (ini buat ambil gambar posisi catur saat ini, buat desain yang keren untuk image nya)

api/vsplayer/move?petak=A7&ke=A8

sama move nya bot nya (buat semua data permainan session yang tersimpan ke json agar selama pertandingan berlangsung bisa langsung get gambarnya dan digerakin lewat chat bot whatsapp (ini nanti jadi APi) maupun langsung lewat web.

pas skakmat juga kirim hasil yang mana yang menang lalu session berakhir disana.

di setiap gambar juga ada rating AI kayak Briliant, Tricky, Best Move, Blunder dll

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://skyechess-arena.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2f4d5315-2e4c-4bed-88ab-1c21eb17f2d9).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
