# Homeland'i sıfırdan kurmak · 21 Aralık 2026

Bu rehber, Homeland baştan kurulsaydı hangi sırayla ne yapılacağını anlatır: RV basamakları, arazi yerleşimi, üretim zinciri, işçiler ve satış. Sayılar topluluk verisinden ve 3 Aralık katalog anlık görüntüsünden. Oyundaki panel farklı söylüyorsa panel geçerli.

## 1. Temel kurallar

1. **Önce talep, sonra arazi.** Her işleme tesisine en değerli son ürünü seç, o ürünün saatlik girdisini hesapla, araziyi bu girdilere göre böl. Araç: `node planner/demand-chain.mjs expand GİRDİ.json`.
2. **İklim olmadan ekim yok.** Sıcaklık isteyen ürün bir adım eksik iklimde %80, iki adım eksik ya da ters iklimde %50 hızla büyür. Işık isteyen ürün Sunlamp olmadan büyümez (Frostpine Needles ve Starfruit %80 ile büyür). Önce üniteyi koy ve işçisini ata, sonra ek.
3. **Sıcak ve soğuk kümeler ayrı.** Bir Heat Furnace ile Cooling Unit'in menzilleri soğuk ya da sıcak ürün isteyen tarlaların üstünde çakışmamalı. Araç: `node planner/farm-layout.mjs YERLEŞİM.json --svg harita.svg`.
4. **Hammadde ve girdi satılmaz.** Bir tarifin girdisi olan hiçbir ürün ve hiçbir hammadde (tohum, ekin, maden, su, aile ürünleri) satılmaz. Satılabilen son üründen en az 50 adet kalır. Araç: `node planner/sell-advisor.mjs ENVANTER.json`.
5. **Her değişikliği ölç.** Bir tarif ya da yerleşim değişikliğinden sonra bir tam döngü (ekim, sulama, hasat, taşıma) bekle ve depodaki artışı kaydet.

## 2. RV basamakları (özet)

| RV | Home Coin | Süre | Önemli açılış |
| --- | ---: | --- | --- |
| 2 | 140 | 30 sn | İşçiler, Storage Unit, taşıma, Kitchen Module |
| 5 | 7.300 | 45 dk | 1 Well, tesis seviye sınırı artar |
| 7 | 69.000 | 2 sa | Heat Furnace, Cooling Unit. 290 Rough Lumber + 360 Coarse-Sifted Ore ister |
| 9 | 260.000 | 3 sa | Sunlamp (1 adet), 2 Well |
| 12 | 1.060.000 | 4,5 sa | Crackle Generator, Power Module, Farmland Lv6 |
| 13 | 1.930.000 | 5 sa | 2. Sunlamp |
| 16 | 4.900.000 | 8 sa | Farmland Lv7 (Cranberry, Agave, hızlı Strawberry) |
| 18 | 11.600.000 | 10 sa | 36 Farmland, 18 Woodland, 9 Mine, Woodland Lv6 (Cocoa, Orange Flower) |
| 19 | 17.100.000 | 11 sa | 3. Sunlamp |
| 21 | 34.300.000 | 13 sa | Farmland Lv8 (Sorghum, Premium Potato, hızlı Agave) |
| 22 | 52.600.000 | 14 sa | 40 Farmland, 4 Well |
| 23–25 | 98,8M / 125,8M / 153,0M | 15–17 sa | 10 Aralık güncellemesiyle geldi; 44 Farmland, 22 Woodland, 2 Floral Windmill |

Malzeme zinciri: RV 7–10 Rough Lumber ve Coarse-Sifted Ore, RV 11–14 Standard Planks ve Sintered Ore Brick, RV 15–18 Laminated Beams ve Refined Ore, RV 19–22 Densified Timber ve Microcrystalline Ore Plate, RV 23–25 Faux-Wood Frame ve Ceramoclast Component. Her basamak bir altındakinden 8 adet ister (Lv4'ten sonra 4). Woodworking Bench (Artisanship) ve Chimney Kiln (Fire) bu yüzden RV yükseltmesinin darboğazıdır; bir sonraki RV'nin malzemesi, önceki yükseltme sürerken üretilmeye başlanmalı.

Kaynak: [metabot.gg Homeland rehberi](https://metabot.gg/en/aniimo/guides/homeland), [aniimotools Farmland](https://aniimotools.dev/systems/homeland/stations/farmland/).

## 3. Arazi: ne, nereye, kaç tane

En iyi ham ürünler (Co-op fiyatıyla, bir tarla ya da ağaç başına saatte, doğru iklimde):

| Ürün | Tesis | Saatte Home Coin | İhtiyaç |
| --- | --- | ---: | --- |
| Sorghum | Farmland Lv8 (RV21) | 4.960 | Işık |
| Agave (hızlı) | Farmland Lv8 + Ecological Module Lv9 | 4.800 | +2 Scorching |
| Premium Potato | Farmland Lv8 | 4.632 | Yok |
| Strawberry (hızlı) | Farmland Lv7 + Ecological Module Lv7 | 2.379 | −1 Cool |
| Cranberry | Farmland Lv7 | 2.205 | −2 Freeze |
| Cocoa | Woodland Lv6 | 2.790 | +2 Scorching |
| Orange Flower | Woodland Lv6 | 2.760 | Işık |
| Coconut | Woodland Lv6 | 2.640 | +2 Scorching |

Bu tabloyu kendi seviyelerinle `node planner/demand-chain.mjs crops SEÇENEK.json` üretir. Ama arazi önce zincirin girdilerine ayrılır; ham satış yalnızca kurala uyan fazlalık içindir ve hammadde satılmadığı için ham ürün aslında işlenip satılır.

Yerleşim kuralları:
- Heat Furnace, Cooling Unit ve Sunlamp etrafındaki 9×9 kareye etki eder. Bu kareye değen her tarla iklimi alır. Kenar tarlaları Build → Ayarlar → Displayed Range ile kontrol et.
- Her küme: ortada ünite, çevresinde aynı iklimi isteyen tarlalar. Bir Cooling Unit Freeze (−2) ya da Cool (−1) ayarlanır; Cranberry ve Maple Syrup Freeze kümesinde, Strawberry, Rose, Ginseng ve Apple Cool kümesinde durur.
- Işık isteyen tarlalar (Grapes, Lavender, Sorghum, Orange Flower, Walnut, Frostpine) Sunlamp kümesinde. Sunlamp sınırı RV9'da 1, RV13'te 2, RV19'da 3.
- İklim istemeyen ürünler (Premium Wheat, Rice, Premium Potato) ünitelerin menzili dışına konur, menzil iklim isteyen tarlalara kalır.
- Storage Unit her kümenin ve işleme tesislerinin yanına; Hauling işçisi tesis çıktısı dolunca depoya taşır, depo uzaksa döngü uzar.
- Ünitenin işçisi şart: Heat Furnace için Fire, Cooling Unit için Ice, Sunlamp için Light. 10 Aralık güncellemesiyle bir Aniimo belirli bir tesise kilitlenebiliyor; iklim ve Sunlamp işçilerini kilitle.
- Yeni Home Plot Layouts özelliğiyle düzen kodla paylaşılabiliyor. İyi çalışan düzenin kodunu kaydet.

## 4. Üretim zinciri

Yöntem:
1. Her işleme tesisi için `node planner/demand-chain.mjs rank` ile birim saatte en çok değer katan tarifi bul. Su kullanan tarifler (Well sınırlı) ayrıca işaretlenir.
2. Seçilen son ürünleri `expand` girdisine yaz (`targets`), sahip olduğun tesis sayısını (`owned`), stokları (`stock`) ve kümelerin verdiği iklimi (`climate`) ekle.
3. Çıktıdaki `copiesNeeded` tesis ve tarla sayısını, `raw` stok yetme süresini, `bottlenecks` eksik tesisi gösterir.
4. Su: Well en fazla 3 (RV22'de 4). Deep Rock, Natural Mineral Spring ve Snowmelt Cold Spring sınırlıdır; suyu birim su başına en çok değer katan son ürüne ver.

Tesis başına en çok değer katan tarifler (katalog verisi, işçi süresiyle, seviye sınırı olmadan):

| Tesis | 1. tarif | 2. tarif |
| --- | --- | --- |
| Blazing Stove | Orange Flower Rice Drink (Lv6) | Shredded Coconut Cake (Lv6) |
| Claw Game Cooker | Premium Berry Chocolate Coconut Pudding (Lv7) | Flower Bread (Lv7) |
| Phonolfactory Table | Lotion (Lv6) | Premium Mixed Perfume (Lv6, su) |
| Crafting Table | Premium Quicksilver Springstone (Lv9, su) | Glitter Powder (Lv9) |
| Carousel Mill | Pearl Powder (Lv6) | Bright Silver Powder (Lv7) |
| Bouncy Brew Keg | Sugar Core Sweet Cone (Lv6) | Red Sorghum Rice Drink (Lv6) |
| Jukebox Dryer | Agave Fiber (Lv8) | Dried Orange Flower (Lv8) |
| Simmering Pot | Potato Starch (Lv7, su) | Orange Flower Syrup (Lv7) |
| Pickling Jar | Sorghum Fermented Mash (Lv6, su) | Candied Orange Flower (Lv5) |
| Joy Wheel Loom | Sisal Plush Mat (Lv5) | Dyed Cotton Fabric (Lv4) |

Bu sıralama tek adımlıktır: ürünün değeri eksi girdilerin satış değeri. Uzun zincirlerde (ör. Cranberry Chocolate) asıl kazanç, zincirin her adımını ayrı tesis saatiyle karşılaştırınca görünür; `expand` bunu tesis sayısıyla verir.

10 Aralık değişikliği: Agave Syrup artık Plain Fresh Water yerine **Natural Mineral Spring** (Well Lv5) istiyor. Agave Syrup, Agave Drink, Candied Orange Blossoms, Orange Flower Syrup ve Sugar Core Sweet Cone'un satış fiyatı ve sipariş ödülü yükseldi (miktar yayımlanmadı). Bu değişiklik `planner/catalog-patches.json` ile katalogda uygulanıyor. Fiyatları Co-op ekranından okuyup `prices` alanına yaz.

## 5. İşçiler

- Tarifler yalnızca 1. seviye iş yeteneği ister; yüksek seviye hız katar. Planting iş yükü dakikada Lv1 60, Lv2 90, Lv3 120, Lv4 150.
- Sekiz kişilik özelliği (Faithful, Instinctive, Nimble, Playful, Energetic, Judicious, Practical, Tenacious) bir tesiste +%20 verim sağlar. Elementi tesisle uyan Aniimo'yu o tesise koy.
- Hauling ancak tesisin çıktı kutusu dolunca başlar. Hauling 3 olan çok yönlü işçiler: Basic Shrubclaw (Earth 3, Grass 2), Basic Leafy (Grass 3, Water 2), Basic Glacy (Water 3, Ice 2).
- Uzman işçiler: Irisalis ve Somniwing Grass 4 ve Leisure 4; Fragrancier Dark 3, Leisure 3, Perfumery 3; Blazen ve Luminelle Lightning 3, Artisanship 3; Thornblade Grass 3, Artisanship 3; Flamerion Fire 3.
- Yemek biterse verim düşer. Wheatmeal porsiyon başına 9.370 enerjiyle en verimli yemek.
- Savaş takımındaki Aniimo'yu işçi yapma; atanan Aniimo savaş ve keşif kadrosundan çıkar. Ayrıntı: [FARM_STAFFING_PLAN.md](FARM_STAFFING_PLAN.md).

## 6. Satış ve siparişler

- Günlük siparişler 04:00 ve 16:00 sunucu saatinde yenilenir. 3 ve 4 yıldızlı siparişler en çok öder. Bedava yenileme haklarını yapamayacağın 1–2 yıldızlı siparişlere kullan; bitirilmeyen sipariş ertesi gün daha az sipariş gelmesine yol açabilir.
- Satış yalnızca `sell-advisor` listesindeki son ürünlerden, en az 50 rezerv bırakılarak yapılır. Bir girdi ürünü çok birikmişse (`convertInstead`), satmak yerine onu kullanan son ürünü üret.
- 10 Aralık: Home Load sınırı iki katına çıktı; Furniture Store alım sınırı artık para birimine bağlı.

## 7. Uygulama sırası (sıfırdan)

1. RV2–7: Wheat ve Rice ile başla, Storage Unit ve Hauling işçisini erkenden koy. Woodworking Bench ve Chimney Kiln'i RV7 malzemesi için hemen kur.
2. RV7: İlk Cooling Unit ve Heat Furnace. Strawberry ve Sugarcane kümeleri.
3. RV9–13: Sunlamp kümesi (Grapes, Lavender). Generator RV12'de; elektrik modunu yalnızca darboğaz tesise ver.
4. RV16: Cranberry (Freeze) ve Agave (Scorching) kümeleri. Ecological Module Lv7 ile hızlı Strawberry.
5. RV18: Woodland Lv6 (Cocoa, Orange Flower, Coconut). Çikolata zincirini su sınırına göre kur.
6. RV21+: Farmland Lv8: Sorghum (ışık), hızlı Agave (Scorching), Premium Potato (iklimsiz).
7. Her basamakta: `demand-chain expand` → `farm-layout` → oyunda yerleştir → bir döngü ölç → `sell-advisor`.

Kaynaklar: [metabot.gg Homeland](https://metabot.gg/en/aniimo/guides/homeland) · [aniimotools istasyonlar](https://aniimotools.dev/systems/homeland/stations/) · [Sunlamp](https://aniimotools.dev/systems/homeland/stations/sunlamp/) · [AniimoVerse Homeland](https://www.aniimoverse.com/guides/homeland) · [GameWith yerleşim rehberi](https://gamewith.ai/aniimo/en/articles/homeland-layout-guide) · [Home Coin yöntemleri](https://allthings.how/aniimo-best-ways-to-farm-home-coins/) · [10 Aralık güncellemesi](https://wikily.gg/aniimo/patches/season-2-echoes-of-the-singing-sea-part-i-december-10-update-notice)
