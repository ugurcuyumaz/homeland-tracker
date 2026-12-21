# Rehberler / Guides

| Rehber | Ne zaman okunur |
| --- | --- |
| [GUNLUK_VE_OYUN_SONU.md](GUNLUK_VE_OYUN_SONU.md) | Her gün ve her hafta ne yapılır, hikâye bitince sıra (Türkçe) |
| [GOREVLER.md](GOREVLER.md) | 262 görevin hepsi adım adım: ana hikâye bölüm sırasıyla, diğerleri bölgeye göre (Türkçe, adımlar oyundaki İngilizce) |
| [ANIIMO_ANSIKLOPEDI.md](ANIIMO_ANSIKLOPEDI.md) | 142 Aniimo: istatistik, beceri, nerede, evrim, zayıflık, takım, Homeland işi (Türkçe) |
| [TAKIMLAR_VE_KADEMELER.md](TAKIMLAR_VE_KADEMELER.md) | Rol başına en iyiler, oyunun element takımları, hesaplı kademe listesi (Türkçe) |
| [META_TAKIMLAR.md](META_TAKIMLAR.md) | Topluluk oylaması, boss ve Egg Heist takımları, son güncellemenin etkisi (Türkçe) |
| [BOSSLAR.md](BOSSLAR.md) | 27 boss: yer, zayıflık, en iyi hasarcı, kırıcı, destek, kolay takım (Türkçe) |
| [BOLGELER.md](BOLGELER.md) | 24 bölgenin seviyesi ve içeriği, hava, gece ya da görev isteyen 125 Aniimo (Türkçe) |
| [SIFIRDAN_KURULUM.md](SIFIRDAN_KURULUM.md) | Homeland'i sıfırdan ya da baştan kurarken: RV sırası, arazi, üretim zinciri, işçiler, satış (Türkçe) |
| [FARMLAND_GUIDE.md](FARMLAND_GUIDE.md) | Farmland döngüsünü okumak, tarif seçmek, sezon tohumu bütçesi (English) |
| [FARM_STAFFING_PLAN.md](FARM_STAFFING_PLAN.md) | En küçük işçi kadrosu ve Wishstar (English) |
| [İklim ve yerleşim kuralları](../planner/kaynaklar/HOMELAND-IKLIM-VE-YERLESIM.md) | Heat Furnace, Cooling Unit, Sunlamp, güç ve depo kuralları (Türkçe) |

GOREVLER, ANIIMO_ANSIKLOPEDI, TAKIMLAR_VE_KADEMELER, BOSSLAR ve BOLGELER `veri/data/` içindeki veritabanından üretilir. Elle düzeltme yerine veriyi güncelle: `node veri/crawl.mjs` (MetaBot.GG'den yeni sayfaları çeker), sonra `node veri/build-guides.mjs`.

Hızlı arama: `node veri/ara.mjs aniimo Stellarys`, `node veri/ara.mjs gorev godo`, `node veri/ara.mjs boss blazen`, `node veri/ara.mjs bolge "Nimbus Fields"`, `node veri/ara.mjs takim Fire`, `node veri/ara.mjs karsi Fire`.

Homeland akışı: `demand-chain expand` ile ihtiyacı hesapla → `farm-layout` ile haritayı çıkar → oyunda kendi kontrollerinle yerleştir → bir döngü ölç → `sell-advisor` ile satış listesini kontrol et.
