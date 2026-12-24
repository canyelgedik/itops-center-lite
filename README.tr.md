# IT Ops Center Lite — Hızlı Kurulum (Türkçe)

Tekrarlayan IT kontrollerini (yedek geri yükleme testi, yama, erişim gözden geçirme, sertifika süresi vb.) kendi sunucunuzda takip edin. Ayrıntılar İngilizce `README.md` dosyasındadır.

## Lite ve Pro
Lite ücretsiz ve açık kaynaktır (AGPL-3.0), tek kişilik kullanım içindir: 1 yönetici hesabı, en fazla 15 aktif kontrol.
**[IT Ops Center Pro](https://canyelgedik.gumroad.com/l/itops-center)**: rollerle sınırsız kullanıcı, işlem geçmişi, yedekleme ve geri yükleme betikleri, sınırsız kontrol ve ticari lisans. Pro'ya geçerken verileriniz korunur.

## Gereksinimler
- Docker Engine 24+ ve Docker Compose v2 (`docker compose`) kurulu bir Linux sunucu
- 1 CPU, 1 GB RAM, 2 GB disk

## Kurulum
```bash
git clone https://github.com/canyelgedik/itops-center-lite.git
cd itops-center-lite
sudo bash install.sh
```
Kurulum; port, saat dilimi, varsayılan dil (`tr` seçebilirsiniz), yönetici hesabı ve örnek kontroller için soru sorar, şifreleri kendisi üretir ve sistemi başlatır.

## Günlük kullanım
| İş | Komut |
| --- | --- |
| Durum | `docker compose ps` |
| Loglar | `docker compose logs -f backend` |
| Yedek | `docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \| gzip > itops-yedek.sql.gz` |
| Güncelleme | Yedek al → `git pull` → `sudo bash install.sh` |

> **`docker compose down -v` asla kullanmayın:** `-v` tüm veriyi siler.
