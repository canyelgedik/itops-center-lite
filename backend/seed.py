"""Starter library of general IT controls, created once on a fresh installation.

Runs only when SEED_SAMPLE_DATA is enabled, the controls table is empty and the
sample set has never been created before. Customers can edit or archive every item.
"""

import config
import db
import settings
from scheduling import generate_tasks, today_local

# (frequency, category_en, title_en, description_en, category_tr, title_tr, description_tr)
SAMPLES = [
    ("daily", "Backup", "Verify backup jobs",
     "Check that all scheduled backup jobs finished successfully and investigate failures.",
     "Yedekleme", "Yedekleme işlerini doğrula",
     "Zamanlanmış tüm yedekleme işlerinin başarıyla bittiğini kontrol et, hataları incele."),
    ("monthly", "Backup", "Backup restore test",
     "Restore a sample of files or a system from backup and confirm the data is usable.",
     "Yedekleme", "Yedekten geri dönüş testi",
     "Yedekten örnek dosya veya sistem geri yükle ve verinin kullanılabilir olduğunu doğrula."),
    ("monthly", "Patch management", "Operating system and security updates",
     "Apply pending OS and security updates to servers and workstations; record exceptions.",
     "Yama yönetimi", "İşletim sistemi ve güvenlik güncellemeleri",
     "Sunucu ve istemcilere bekleyen güncellemeleri uygula; uygulanamayanları kaydet."),
    ("weekly", "Endpoint security", "Antivirus / EDR status review",
     "Check that every endpoint reports in, signatures are current and alerts are handled.",
     "Uç nokta güvenliği", "Antivirüs / EDR durum kontrolü",
     "Tüm cihazların raporladığını, imzaların güncel olduğunu ve uyarıların ele alındığını kontrol et."),
    ("weekly", "Monitoring", "Disk capacity and log review",
     "Review disk usage trends and critical system logs on key servers.",
     "İzleme", "Disk kapasitesi ve log incelemesi",
     "Kritik sunucularda disk kullanımını ve önemli sistem loglarını gözden geçir."),
    ("monthly", "Access management", "Leaver account check",
     "Confirm that accounts of people who left or changed roles were disabled or adjusted.",
     "Erişim yönetimi", "Ayrılan personel hesap kontrolü",
     "İşten ayrılan veya görevi değişen kişilerin hesaplarının kapatıldığını ya da güncellendiğini doğrula."),
    ("quarterly", "Access management", "User access review",
     "Review who has access to critical systems and remove what is no longer needed.",
     "Erişim yönetimi", "Kullanıcı erişim gözden geçirmesi",
     "Kritik sistemlere kimin eriştiğini gözden geçir, artık gerekmeyen yetkileri kaldır."),
    ("quarterly", "Access management", "Privileged account review",
     "Review administrator and service accounts; rotate shared credentials where required.",
     "Erişim yönetimi", "Yetkili hesap gözden geçirmesi",
     "Yönetici ve servis hesaplarını gözden geçir; gerekiyorsa ortak şifreleri değiştir."),
    ("monthly", "Network", "Certificate expiry check",
     "List SSL/TLS certificates expiring in the next 60 days and plan their renewal.",
     "Ağ", "Sertifika süre kontrolü",
     "Önümüzdeki 60 gün içinde süresi dolacak SSL/TLS sertifikalarını listele, yenilemeyi planla."),
    ("semiannual", "Network", "Firewall rule review",
     "Review firewall rules, remove unused or overly broad rules and document changes.",
     "Ağ", "Güvenlik duvarı kural incelemesi",
     "Güvenlik duvarı kurallarını gözden geçir, kullanılmayan veya fazla geniş kuralları kaldır."),
    ("monthly", "Infrastructure", "Server room and UPS check",
     "Check temperature, UPS battery status and alarms in the server room.",
     "Altyapı", "Sistem odası ve UPS kontrolü",
     "Sistem odasında sıcaklık, UPS akü durumu ve alarmları kontrol et."),
    ("semiannual", "Asset management", "Hardware inventory update",
     "Reconcile the hardware inventory with what is actually in use.",
     "Varlık yönetimi", "Donanım envanteri güncellemesi",
     "Donanım envanterini fiilen kullanılan cihazlarla karşılaştır ve güncelle."),
    ("annual", "Asset management", "Software license review",
     "Review license counts and renewal dates; plan renewals and remove unused licenses.",
     "Varlık yönetimi", "Yazılım lisans gözden geçirmesi",
     "Lisans adetlerini ve yenileme tarihlerini gözden geçir; kullanılmayanları kaldır."),
    ("annual", "Business continuity", "Disaster recovery exercise",
     "Run a recovery exercise for a critical service and record lessons learned.",
     "İş sürekliliği", "Felaket kurtarma tatbikatı",
     "Kritik bir servis için kurtarma tatbikatı yap ve çıkarılan dersleri kaydet."),
]

_FLAG = "sample_data_created"


def seed_sample_controls():
    if not config.SEED_SAMPLE_DATA:
        return

    turkish = config.DEFAULT_LANGUAGE == "tr"
    start = today_local()

    with db.get_cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(20261021)")

        if settings.get_flag(cur, _FLAG):
            return

        cur.execute("SELECT COUNT(*) AS n FROM controls")
        if cur.fetchone()["n"] > 0:
            settings.save(cur, {_FLAG: True}, "system")
            return

        # Lite keeps room under its control limit for the user's own controls.
        for freq, cat_en, title_en, desc_en, cat_tr, title_tr, desc_tr in SAMPLES[:8]:
            cur.execute(
                """
                INSERT INTO controls (title, description, category, frequency, start_date)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (
                    title_tr if turkish else title_en,
                    desc_tr if turkish else desc_en,
                    cat_tr if turkish else cat_en,
                    freq,
                    start,
                ),
            )

        generate_tasks(cur)
        settings.save(cur, {_FLAG: True}, "system")
        db.audit(cur, "system", "sample_data", "control", None, {"count": len(SAMPLES)})

    print(f"[seed] Created {len(SAMPLES)} example controls", flush=True)
