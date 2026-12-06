# NichePilot

Etsy'deki dijital ürünleri, resmi Etsy Open API ile araştırmak için oluşturulan panel.

## Kurulum (komut yazmadan)

1. GitHub sayfasında **Code → Download ZIP** ile projeyi indir ve zip'i aç.
2. [Node.js](https://nodejs.org/en/download) kurulu değilse kur (LTS sürümü yeterli).
3. Klasördeki başlatma dosyasına çift tıkla:
   - **macOS:** `NichePilot-Baslat.command`. İlk açılışta macOS engellerse dosyaya sağ tıkla → **Aç** → **Aç**.
   - **Windows:** `NichePilot-Baslat.bat`. "Windows korumalı" uyarısı çıkarsa **Ek bilgi → Yine de çalıştır**.
4. İlk açılışta kurulum 1–2 dakika sürer, sonra tarayıcı kendiliğinden açılır.
   Açılan pencereyi kapatınca uygulama durur.

Terminal kullanmayı biliyorsan: `npm install`, ardından `npm run dev`, sonra `http://localhost:3000`.

## Etsy API anahtarı

Uygulama verileri Etsy'nin resmi Open API'sinden çeker. Her kullanıcının **kendi** ücretsiz
anahtarı olmalıdır:

1. https://www.etsy.com/developers/register adresinde Etsy hesabınla bir uygulama oluştur.
   Etsy yeni uygulamaları onaylayabilir; bu biraz zaman alabilir.
2. https://www.etsy.com/developers/your-apps sayfasında **Keystring** ve **Shared Secret** değerlerini kopyala.
3. Uygulamada sağ üstteki **Etsy anahtarı ekle** düğmesine bas, iki değeri yapıştır ve
   **Kaydet ve doğrula**'ya tıkla.

Anahtar yalnızca o tarayıcıda (localStorage) saklanır. Her istekte uygulamanın kendi
sunucusuna gönderilir, sunucu da onu sadece Etsy'ye iletir; diske yazılmaz.

İstersen anahtarı tarayıcı yerine `.env.local` dosyasına da koyabilirsin (`.env.example`
dosyasını `.env.local` adıyla kopyalayıp doldur). Tarayıcıda girilen anahtar her zaman önceliklidir.

## Projeyi paylaşırken

`.env.local` dosyası senin kişisel Etsy anahtarını içerir; **paylaşma**. Git ile paylaşırsan
zaten dışarıda kalır (`.gitignore`). Zip ile paylaşacaksan `.env.local`, `node_modules`,
`.next`, `output` ve `tmp` klasörlerini dışarıda bırak.

## İlk modül: Dijital ürün arama

- Etsy'de anahtar kelimeyle arama yapar.
- Fiziksel ürünleri sonuçtan çıkarır (Etsy API'deki `download` türü dijital ürün olarak ele alınır).
- İlk arama sayfasındaki yüksek favorili 30 dijital adayı derin inceler.
- Her adayın yorum sayısını resmi liste-yorum uç noktasından alır.
- Yorum ve favori sinyalleriyle karşılaştırmalı bir başarı puanı üretir.
- Başlık, açıklama, etiketler, fiyat ve Etsy ürün bağlantısını gösterir.
- Etsy'nin resmi görsel uç noktasından ürün kapaklarını getirir.
- Tahmini aylık satış, aylık ciro (MRR), ömür boyu satış ve tahmin güvenini hesaplar.

## NP-2.0 tahmin modeli

Tüm fiyat ve gelirler günlük kur verisiyle USD'ye çevrilir. Ömür boyu satış tahmini;
%10 yorum bırakma varsayımına dayanan yorum modelini, görüntülenme-dönüşüm modelini ve
favori-satın alma modelini ağırlıklı geometrik ortalamayla birleştirir. Güncel aylık hızda
son 30 ve 90 gündeki gerçek yorum tarihleri daha yüksek ağırlık alır. Yıllık tahmin güncel
hız, ürün yaşam döngüsü ve ürün türüne ait mevsimsellik kullanılarak oluşturulur.

Detay ekranında bu ay, son 12 ay ve tüm zamanlar filtreleriyle tahmini satış, USD ciro ve
yorum grafikleri bulunur. Geçmiş seri gerçek rakip siparişleri değildir; erişilebilen yorum
tarihleriyle ankrajlanan geriye dönük modeldir. Geçmiş fiyatın güncel USD fiyatıyla aynı
kaldığı varsayılır. Bugünden itibaren periyodik anlık görüntüler biriktirildiğinde model,
gerçek favori/yorum/görüntülenme değişimleriyle ayrıca kalibre edilebilir.

Başarı puanı bir karşılaştırma sinyalidir. Rakiplerin gerçek satış veya ciro verisi Etsy API tarafından paylaşılmadığı için bu uygulama bu bilgileri kesin veri gibi göstermez.

## Niche Finder

Niche Finder kullanıcıdan arama istemeden 36 planlı dijital ürün alt pazarını tarar. Her alt
pazarda ilk Etsy sonuç sayfasını (100 ürün) örnekler, yalnızca dijital listingleri ayırır ve en güçlü
(en fazla) altı rakibin yorum geçmişini derin inceler. İlk üç kanıt ürününün Etsy görseli ve bağlantısı
sonuçlara eklenir.

Fırsat puanı talep (%39), rekabet avantajı (%27), kanıtlanmış gelir/satış (%22), trend (%9)
ve dijital ürün fiyat avantajını (%3) birleştirir. En az bir kanıtlı kazananı olmayan veya talep eşiğini
geçemeyen pazarlar sonuç listesinden çıkarılır. Araştırma her Etsy anahtarı için ayrı olarak iki saat bellekte tutulur; aynı
sekme tekrar açıldığında API kotası yeniden harcanmaz.

Algoritma Etsy'nin özel Marketplace Insights arama hacmini okuyamaz. Bu nedenle talebi;
görüntülenme, favori, son 90 günlük yorum hızı, tahmini satış ve USD ciro sinyalleriyle
ölçer. Aktif dijital ürün sayısı, API arama toplamının iki sayfalık örnekte gözlenen dijital
ürün oranıyla düzeltilmiş tahminidir.
