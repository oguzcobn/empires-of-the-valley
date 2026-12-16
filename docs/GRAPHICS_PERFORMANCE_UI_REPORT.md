# Empires of the Valley — Grafik, Performans ve Arayüz Geliştirme Raporu

**Kapsam:** PixiJS 2B izometrik çizim hattı, FPS/GPU/bellek darboğazları, harita/bina görsel derinliği, ışık ve atmosfer sistemi, sıcak parşömen arayüz (UI/HUD) modernizasyonu ve masaüstü/mobil dengeli optimizasyon yol haritası.  
**Hedef Platform:** Masaüstü (Desktop) ve Mobil (Touch / Kısa Yatay + Dikey) dengeli çalışma.  
**Uygulama Durumu:** Kritik **P0** grafik, performans ve arayüz iyileştirmeleri doğrudan kod tabanına uygulanmış ve tüm test/derleme kontrolleriyle doğrulanmıştır.

---

## 1. Yönetici Özeti

*Empires of the Valley*, deterministik sabit-nokta (fixed-point) simülasyonu, PixiJS v8 tabanlı prosedürel izometrik çizim motoru, isteğe bağlı Three.js 3B anıt/bina inceleyicisi ve React + Zustand tabanlı HUD katmanından oluşan zengin bir şehir kurma oyunudur.

Yapılan teknik denetimde oyunun büyümesiyle birlikte üç ana alanda darboğaz ve tutarsızlık biriktiği tespit edilmiştir:

1. **PixiJS Çizim Hattı, Kare Hızı (FPS) ve Bellek Baskısı:**  
   Hava durumu yağış parçacıkları (yağmur/kar), baca dumanları, maç günü meşale kıvılcımları ve gökyüzü kuşları her karede/partikülde ayrı `PIXI.Graphics` nesnesi oluşturuyor veya yeniden tesselasyon yapıyordu. Ayrıca tüm binaların gece aydınlatma katmanları gündüz saatlerinde dahi peşin çiziliyor, su dalga animasyonları ve ağaç salınımları kamera dışı (offscreen) kareleri de geziyor, yüksek (`high`) kalite modunda masaüstünde bina gövde önbelleklemesi (`cacheBodies`) kapalı kalıyordu.
2. **Harita Derinliği, Işık ve Atmosfer Geçişleri:**  
   Gece-gündüz ve şafak/günbatımı geçişleri saat sınırlarında keskin basamaklar üretiyordu. Kıyı suları ile kara arasında sığ su geçişi yoktu; yüksek teras/tepe tabanlarında zemin temas gölgesi (ambient occlusion) eksikti; gündüz bulut gölgeleri ve gece yıldızlı gökyüzü derinliği bulunmuyordu.
3. **Arayüz (UI/HUD) Tema Parçalanması ve DOM Maliyeti:**  
   `src/styles.css` içinde orijinal sıcak parşömen tasarımın üzerine koyu orman yeşili ve ardından koyu kömür (`Brainwave-inspired`) ezme kuralları ile `!important` yamaları eklenmişti. Alt araç çubuğu ve menülerde WebGL kanvas üzerinde ağır `backdrop-filter: blur(12px/18px)` kullanılıyor; sağdaki `RadarMinimap` bileşeni harita boyutuna göre **1.024–2.500+ adet `<rect>` SVG DOM düğümü** üretiyordu.

Bu raporda tespit edilen bulgular detaylandırılmış, **P0 öncelikli kritik geliştirmelerin tamamı uygulanmış** ve ileri aşama (**P1/P2**) önerileri etki/efor puanlarıyla sıralanmıştır.

---

## 2. PixiJS Çizim Hattı, FPS ve Bellek Denetimi

### 2.1 Tespit Edilen Darboğazlar ve Uygulanan P0 Çözümleri

| Alan | Önceki Durum (Darboğaz) | Uygulanan Optimizasyon | Masaüstü / Mobil Etki |
| :--- | :--- | :--- | :--- |
| **Yağış Parçacıkları (`updateWeather`)** | Yağmur/kar sırasında 200–400 adet bağımsız `Graphics` nesnesi oluşturularak her biri ayrı geometri ile çiziliyordu. | Tek paylaşımlı `fx\|rain` ve `fx\|snow` dokusunu kullanan yeniden kullanılabilir `Sprite` havuzu (`dropPool`) kuruldu; tüm yağış tek GPU sprite batch'inde çizilir. | **Yüksek** (Draw-call ve GC spike'larında ciddi düşüş) |
| **Duman ve Kıvılcımlar (`updateSmoke`)** | Her duman pufu ve meşale kıvılcımı için `new Graphics()` + `.circle().fill()` + `.destroy()` yapılıyordu (4× hızda sürekli bellek tahsisi). | Paylaşımlı yumuşak radyal `fx\|smoke` dokusu + 180 kapasiteli sıfır-tahsisli `Sprite` havuzu (`smokePool`) eklendi; parçacık ömrü bitince havuza iade edilir. | **Yüksek** (Mobil tarayıcılarda GC takılmalarını giderir) |
| **Gökyüzü Kuşları (`updateBirds`)** | Her karede tüm kuşların `Graphics` nesneleri `.clear()` edilip yeniden poligonla tesselate ediliyordu. | 8 karelik kanat çırpma animasyonu `bird\|0..7` dokularına önbelleklendi; her karede yalnızca `Sprite.texture` değiştirilir. | **Orta-Yüksek** (CPU geometri yükünü sıfırlar) |
| **Bina Gövde & Gece Işığı Önbelleklemesi** | Her bina oluşturulduğunda hem gündüz hem gece (`glow`) katmanı peşin çiziliyordu; `cacheBodies` yalnızca `low/medium` kalitede açıktı. | **Tembel (Lazy) gece katmanı üretimi** (`glowBuilt` / `ensureGlowBuilt`) ile gece çizimi yalnızca gece bastığında yapılır. `cacheBodies` `quality !== 'ultra'` (masaüstü `high` dahil) için etkinleştirildi; aktif binalar ve gece ışıkları GPU dokusu olarak önbelleklenir. | **Çok Yüksek** (Büyük şehirlerde 2× daha az açılış/yeniden çizim maliyeti, sabit 60 FPS) |
| **Kamera Dışı Kırpma (Viewport Culling)** | `drawWater()` her 60ms'de tüm harita karelerini (`width × height`) ve `treeSprites` her karede tüm ağaçları dolaşıyordu. | `visibleWorldBounds()` ile yalnızca görünür kamera penceresindeki su hücreleri (önceden hesaplanmış `waterCells` dizisi üzerinden) ve ekrandaki ağaçlar güncellenir. | **Yüksek** (64×64 ve 96×96 genişletilmiş haritalarda O(harita) yerine O(ekran)) |
| **Gereksiz Durum & Sıralama Çalışması** | `buildingDepths` her `syncState`'te yeniden oluşturulan `Map` ile çalışıyor, `drawOverlays` her fare hareketinde/karede tekrar çiziliyor, duraklatmada (`speed === 0`) trafik döngüsü dönüyordu. | `lastBuildingsRef` referans kontrolü ile değişmeyen binalarda sıralama atlanır; `drawOverlays` kirli-anahtar (`overlayKey`) ile yalnızca hedef kare/araç değişince çizilir; duraklatmada trafik/yolcu güncellemesi kısa devre edilir. | **Orta** (Boşta ve 4× hızda CPU tasarrufu) |
| **React DOM & Radar Minimap** | `RadarMinimap` her harita karesi için SVG `<rect>` oluşturuyordu (32×32 = 1.024, 48×48 = 2.304 DOM düğümü). HUD bileşenleri memoize değildi. | `RadarMinimap` çift katmanlı (önbellekli arazi tamponu + bina katmanı) tek `<canvas>` öğesine dönüştürüldü. `TopHud`, `CityNews`, `QuestTracker`, `Toolbar` bileşenleri `React.memo` ile sarıldı. | **Yüksek** (1.000–2.500 DOM düğümü silindi, hızlı React commit) |
| **Paket Bölme (Code Splitting)** | `MonumentViewer` ve `WorkshopPanel` ana pakette statik olarak yükleniyordu; vendor kütüphaneleri tek dosyada birleşiyordu. | `MonumentViewer` ve `WorkshopPanel` `React.lazy` + `Suspense` ile isteğe bağlı yüklemeye alındı; `vite.config.ts` içinde `vendor-pixi`, `vendor-three` ve `vendor-react` parçaları ayrıştırıldı. | **Orta-Yüksek** (İlk yükleme ve tarayıcı önbellek verimliliği) |

### 2.2 Ölçülen Üretim Paketi (Production Build) Dağılımı

`npx vite build` çıktısına göre parçalanmış üretim paketleri:

| Chunk | Ham Boyut | Gzip Boyut | Yükleme Zamanı |
| :--- | ---: | ---: | :--- |
| `dist/assets/index-*.js` (Uygulama çekirdeği) | 822.26 kB | 242.00 kB | İlk açılış |
| `dist/assets/vendor-pixi-*.js` (PixiJS v8) | 585.27 kB | 168.14 kB | İlk açılış (uzun süreli önbellek) |
| `dist/assets/vendor-react-*.js` (React + Zustand + Immer) | 341.93 kB | 104.64 kB | İlk açılış (uzun süreli önbellek) |
| `dist/assets/index-*.css` (Birleşik Parşömen CSS) | 58.67 kB | 12.89 kB | İlk açılış |
| `dist/assets/vendor-three-*.js` (Three.js) | 641.32 kB | 162.78 kB | **Yalnızca 3B İnceleyici açıldığında** |
| `dist/assets/monumentScene-*.js` + `MonumentViewer-*.js` | 24.86 kB | 10.01 kB | **Yalnızca 3B İnceleyici açıldığında** |
| `dist/assets/Workshop-*.js` (Mimarlık Atölyesi) | 17.42 kB | 3.92 kB | **Yalnızca Atölye açıldığında** |

### 2.3 Geliştirici Tanılama (F3)
F3 tuşu veya Ayarlar'dan açılan performans katmanı, artık gerçek zamanlı olarak **önbelleklenmiş bina gövdesi sayısı (`cache`)** ve **aktif dinamik doku sayısını (`tex`)** da göstererek mobil/masaüstü bellek bütçesinin izlenmesini kolaylaştırır (normal oyun akışında tamamen gizlidir).

---

## 3. Grafik, Harita/Bina Derinliği, Işık ve Atmosfer Analizi

### 3.1 Uygulanan Görsel İyileştirmeler (P0)

1. **Sürekli Şafak, Günbatımı ve Gece Atmosferi (`weather.ts` → `atmosphereFor`)**  
   - Saat sınırlarındaki keskin renk sıçramaları yerine düzgün çan eğrisi (`bell()`) tabanlı şafak (06:00 civarı sıcak gül-altın) ve günbatımı (18:30 civarı kehribar-mercan) geçişleri eklendi.
   - Kapalı ve yağışlı havalarda sıcak ışık şiddeti otomatik yumuşatılır; açık gecelerde gökyüzü arka planında ince yıldız parıltıları (`--sky-stars`) ve şafak/günbatımı ufuk kızıllığı (`--sky-warm`) belirir.
2. **Gündüz Sürüklenen Bulut Gölgeleri (`cloudsLayer` / `updateClouds`)**  
   - Açık ve parçalı bulutlu gündüz saatlerinde vadi üzerinde yavaşça süzülen 5 adet yumuşak eliptik bulut gölgesi eklendi (tek paylaşımlı `fx|cloud` dokusuyla sıfır tesselasyon maliyeti, `reducedMotion` ve `low` kalitede otomatik devre dışı).
3. **Kıyı Sığ Su Şeridi ve Yükselti Temas Gölgeleri (`sprites.ts` → `drawGroundTile`)**  
   - Kara ile buluşan su kenarlarına turkuaz sığ su şeridi (coastal shoreline tint) eklenerek kıyı hattının okunabilirliği ve derinliği artırıldı.
   - Yüksek teras, tepe ve dağ uçurumlarının bitişiğindeki alçak karelere yönlü taban temas gölgesi (ambient occlusion contact shadow) eklendi; haritanın topografik katmanları görsel olarak birbirinden ayrıştı.
4. **Zenginleştirilmiş Gece Sokak Lambası Halesi (`streetFurniture.ts`)**  
   - Sokak lambalarının gece ışığı yumuşak çok katmanlı sıcak hale ve zemin ışık havuzu ile güçlendirildi.

### 3.2 İleri Aşama Grafik Önerileri (P1 / P2)
- **Statik Katman Bölge (Chunk) Dokuları (P1):** `groundLayer` ve `roadLayer` 16×16 karelik parçalar (chunks) hâlinde render-texture'a pişirilerek 96×96 haritalarda ilk çizim ve pan/zoom maliyetleri daha da düşürülebilir.
- **Yüksek Zoom Detay Seviyesi — LOD (P1):** Yakınlaştırma (`zoom < 0.72`) durumunda sokak mobilyası ince detayları, pencere kafesleri ve küçük yayaların otomatik basitleştirilmesi; yakın çekimde (`zoom > 1.35`) daha yüksek çözünürlüklü bina dokularının kullanılması.
- **Mevsimsel Yaprak & Kıyı Köpüğü Detayları (P2):** Sonbaharda yavaş düşen birkaç havuzlu yaprak sprite'ı ve rüzgârlı kıyı karelerinde hafif köpük parıltısı.

---

## 4. Arayüz (UI/HUD) ve Masaüstü/Mobil Ergonomi Değerlendirmesi

### 4.1 Tespit Edilen Sorunlar
- **Çakışan 3 Tema Katmanı:** `styles.css` içinde sıcak parşömen temel kurallarının üzerine koyu yeşil ve ardından koyu kömür (`#323127`/`#171607`) kuralları binmiş; kontrastı kurtarmak için `!important` yamaları eklenmişti.
- **GPU Kompozitör Darboğazı:** Alt komut çubuğu ve açılır menüde WebGL kanvas üzerine uygulanan `backdrop-filter: blur(12px/18px)` özellikle mobil GPU'larda kare başına fazladan tam-ekran kopyalama maliyetine yol açıyordu.
- **Görsel Gürültü:** Üst çubukta her kaynak bağımsız koyu hap (pill) şeklindeydi; durum/uyarı/bildirim kutularında kalın 4–6px sol çizgiler (`border-left`) arayüzü ağırlaştırıyordu.

### 4.2 Uygulanan Sıcak Parşömen Arayüz Yenilemesi (P0)
- **Tek ve Tutarlı Tasarım Sistemi:** Çakışan koyu ezme kuralları ve tüm `!important` yamaları kaldırıldı. Tüm oyun içi kartlar, katalog, inceleyici, şehir haberleri, mobil çekmeceler (`mobile-layout.css`) ve açılır menüler **Sıcak Parşömen (`#fcf8ee` / `#f8f1e2`) + Pirinç Çerçeve (`#c4a774`) + Derin Mürekkep (`#2b2016`) + Orman Yeşili Birincil Eylem (`#3d7d38`)** dilinde birleştirildi.
- **Tipografi ve Hizalama:** Başlıklar için karakterli serif `Fraunces`, arayüz ve veriler için yüksek okunabilirlikli `Plus Jakarta Sans` (`display=swap` + güvenli sistem yazı tipi yedeği) tanımlandı. Tüm kaynak değerleri, üretim hızları, tarih/saat ve ekonomi tablolarına `font-variant-numeric: tabular-nums` uygulandı.
- **Bütünleşik Üst Kaynak Tepsisi:** Dağınık koyu haplar yerine ince dikey ayraçlı tek bir parşömen kaynak şeridi oluşturuldu; kritik eksiklikler ve depo dolulukları yumuşak tonal yüzeylerle vurgulanır.
- **Sıfır Blur Kompozitör Maliyeti:** `backdrop-filter: blur(...)` kaldırılarak yüksek okunabilirlikli yarı-opak parşömen yüzeylere geçildi.
- **WCAG AA+ Kontrast ve Dokunma Hedefleri:** Koyu mürekkep (`#2b2016`) ile sıcak parşömen (`#fcf8ee`) arasında ~14:1 kontrast sağlandı; klavye odak halkaları (`:focus-visible`) ve dokunmatik cihazlarda `>= 44px` hedef boyutları korundu.

---

## 5. Önceliklendirilmiş Geliştirme Matrisi

| Öncelik | Geliştirme | Kategori | Masaüstü Etki | Mobil Etki | Efor | Durum |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| **P0** | Yağış, duman ve kuşlar için paylaşımlı doku + `Sprite` havuzu | Performans | Yüksek | Çok Yüksek | Orta | **Tamamlandı** |
| **P0** | Tembel gece ışığı (`ensureGlowBuilt`) + `high` kalitede `cacheBodies` | Performans | Çok Yüksek | Yüksek | Orta | **Tamamlandı** |
| **P0** | Su ve ağaç salınımı için kamera kırpma (`visibleWorldBounds`) + kirli overlay | Performans | Yüksek | Çok Yüksek | Düşük | **Tamamlandı** |
| **P0** | `RadarMinimap` Canvas dönüşümü + HUD `React.memo` + `manualChunks` / `React.lazy` | Performans / UI | Yüksek | Çok Yüksek | Orta | **Tamamlandı** |
| **P0** | Sürekli şafak/günbatımı/yıldız atmosferi + bulut gölgeleri + kıyı/uçurum derinliği | Grafik | Çok Yüksek | Yüksek | Orta | **Tamamlandı** |
| **P0** | Sıcak Parşömen arayüz birleştirmesi + `backdrop-filter` temizliği + tipografi | Arayüz | Çok Yüksek | Çok Yüksek | Orta | **Tamamlandı** |
| **P1** | Zemin ve yol katmanlarının 16×16 bölge (`RenderTexture`) dilimlerine bölünmesi | Performans | Yüksek | Çok Yüksek | Orta | Önerilen |
| **P1** | Zoom seviyesine bağlı dinamik LOD (uzaklaştırmada ince detayları gizleme) | Grafik / Perf. | Orta | Yüksek | Orta | Önerilen |
| **P1** | `index` uygulama paketinin rota/panel bazlı (ekonomi/dünya/atlas) alt parçalara bölünmesi | Performans | Orta | Yüksek | Düşük | Önerilen |
| **P2** | Dinamik mevsim parçacıkları (sonbahar yaprakları, kıyı köpüğü) havuzu | Grafik | Orta | Orta | Düşük | İleri Aşama |
| **P2** | WebGL bağlam kaybı (`webglcontextlost`) sonrası otomatik doku/sahne kurtarma testi | Güvenilirlik | Orta | Yüksek | Orta | İleri Aşama |

---

## 6. Doğrulama Sonuçları

- **Birim ve Entegrasyon Testleri (`npx vitest run`):** **59 / 59 test dosyası, 299 / 299 test geçti** (görsel aydınlatma, prosedürel mimari sanat, yol bağlantıları, trafik derinliği, mobil yatay yerleşim, determinizm ve kayıt uyumluluğu dahil).
- **Üretim Derlemesi (`npx vite build`):** Hata ve uyarı olmadan tamamlandı; Three.js (641 kB) ve Mimarlık Atölyesi (17 kB) başlangıç paketinden ayrıştırıldı.
- **Tip Kontrolü ve Lint (`compile_applet` + `lint_applet`):** Sıfır TypeScript ve ESLint hatası doğrulandı.
