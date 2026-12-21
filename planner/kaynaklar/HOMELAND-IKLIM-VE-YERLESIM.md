# Homeland iklim, güç ve yerleşim kuralları (kaynak kontrolü 16 Aralık 2026)

Topluluk referansıdır. Canlı ekranla çelişirse canlı ekran geçerli. Kaynaklar en altta.

## İklim tesisleri
- **Heat Furnace / Cooling Unit:** etrafındaki 9×9 kare. Bu alana değen her tarla ve tesis iklimi alır. Fiyat 8.200, tek seviye. Yerleştirme sınırı RV17'den itibaren 3'er.
- **İşçi şart:** Heat Furnace'ı Fire (Lv1), Cooling Unit'i Ice (Lv1–2) bir Aniimo çalıştırmalı. İşçisi yoksa iklim vermez. Önce üniteyi yerleştir ve işçisini ata, sonra ek.
- **Ürün istekleri:** +1 Baby Ginger, Cherry Blossom, Chestnut · +2 Cocoa, Coconut, Agave, Sugarcane, Palm Bark, Natural Rubber · −1 Strawberry, Rose, Apple, Ginseng · −2 Cranberry, Maple Syrup. Tam liste: `audits/2026-12-03/production-data.json` → `recipes[].temperature`.
- **Eksik iklim:** ±1 eksikse hız %80, ±2 eksikse hız %50 (aniimotools). Aniimoverse ise ürünün "The temperature is not suitable" ile durduğunu söylüyor. Canlı kanıt (16 Aralık): ısıtıcısız Cocoa'da hasat yaklaşık 80 dk, temel süre 40 dk, yani %50 hız.
- **Ters iklim:** serin ürün ısıtıcının yanında, hiç ünite olmamasından daha kötü durumda. Sıcak, ılık ve soğuk kümeleri ayrı tut.
- **Sunlamp:** etrafındaki 9×9 kare, Light işçisi şart. Yerleştirme sınırı RV9'da 1, RV13'te 2, RV19'da 3. Lavender, Grapes, Sorghum, Walnut, Orange Flower ışıksız büyümez; Frostpine Needles ve Starfruit ışıksız %80 hızla büyür.
- **10 Aralık:** Agave Syrup artık Natural Mineral Spring istiyor (`planner/catalog-patches.json`). Aniimo belirli bir tesise kilitlenebiliyor; iklim ve Sunlamp işçilerini kilitle.

## Güç
- **Crackle Generator** watt değerleri: L1 600, L2 800, L3 1.000, L4 1.200, L5 1.500, L6 1.800.
- Satın alma L1'de 21.000. Yükseltme bedelleri: L2 45.000 · L3 120.000 · L4 340.000 · L5 720.000 · L6 1.250.000.
- Yerleştirme sınırı RV18'de 3.
- Elektrikli modda çalışan tesis, mor kareye (jeneratör veya Crackle Power Pole) değmeli. Katalogda elektrikli süre, işçili süreden kısa (ör. Cranberry Chocolate işçiyle 405 sn, elektrikle 270 sn).

## Depo ve taşıma
- Storage Unit, Hauling işçisinin dolu tesis çıktısını Home deposuna taşımasını sağlar. Depo yoksa taşıma da yok. Menzil sayısı yayımlanmamış. Depoyu işleme tesislerinin yanına ve yürüyüş yolunun üstüne koy. Bu hesapta 6/6.

## Yerleşim kontrolü
- Build → Ayarlar → **Displayed Range** ile menzil katmanını aç. Bir bloğu ekmeden önce parselin yakın ve uzak kenarını kontrol et.
- Build'de ünite yerleştirirken oyun "Recommended 🔥/❄" ve "Recommendations met" etiketleri gösteriyor. "Requirements 🔥" etiketi, iklimi eksik bir parseli işaret ediyor.
- Topluluk RV18 tavsiyesi: aniimoguide planlayıcısı RV18'de saatte 377.813 Home Coin ile Cranberry Chocolate, Dried Strawberries ve Coconut Cooler satışını öneriyor.

## Etkinlik (Starfrost Ode, 10 Aralık – 20/21 Ocak)
- Günlük 4 görev 800 Frostbell veriyor: 3 Home order, 1 Co-op satışı, 1 Park gezisi, 1 arkadaş toprağı. Görevler 04:00 sunucu saatinde sıfırlanıyor.
- Frostpine ve Baby Ginger tohumu tanesi 4 Frostbell. Günde en fazla 200 tohum. Tohum başına 8 ürün, 40 dk.
- Joy Point: Pine Needle Ginger Candy, Pine Needle Ginger Tea ve Pine Needle Wreath 20 · Cedarwood Incense 10 · Pine Needle Dye, Ginger Dye ve Gingerbread Base 8 · Gingerbread Man Stocking 4.
- Pine Needle Dye = 8 Frostpine + 17 Plain Fresh Water (Carousel Mill Lv1).
- Gingerbread Man Stocking = Pine Needle Dye + Ginger Dye + Cotton Fabric (Joy Wheel Loom).

Kaynaklar: [aniimotools istasyonlar](https://aniimotools.dev/systems/homeland/stations/) · [Heat Furnace](https://aniimotools.dev/systems/homeland/stations/heat-furnace/) · [Cooling Unit](https://aniimotools.dev/systems/homeland/stations/cooling-unit/) · [Crackle Generator](https://aniimotools.dev/systems/homeland/stations/crackle-generator/) · [Aniimoverse Homeland](https://www.aniimoverse.com/guides/homeland) · [Home Season](https://aniimotools.dev/systems/homeland/home-season/) · [aniimoguide RV planlayıcı](https://aniimoguide.com/homeland)
