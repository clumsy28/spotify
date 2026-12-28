# Spotify Listening Stats

Spotify hesabına bağlanıp dinleme verilerini tek ekranda gösteren bir mobil uygulama (Expo + React Native, iOS / Android / web).

## Neler gösteriyor

- **Profil:** ad, e-posta, ülke ve abonelik türü (Free / Premium)
- **Şu an çalan:** o an dinlediğin şarkı ve sanatçı
- **Son dinlenenler:** en son çalınan 5 şarkı
- **En çok dinlenenler:** son 6 ayın en çok dinlenen 5 şarkısı ve 5 sanatçısı

Giriş, Spotify'ın **OAuth PKCE** akışıyla yapılır: uygulamada gizli anahtar (client secret) yoktur. Oturum cihazda `expo-secure-store` ile şifreli saklanır.

## Kurulum

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)'da bir uygulama oluştur ve **Client ID**'yi kopyala.
2. Projeyi kur ve ortam dosyasını hazırla:
   ```sh
   npm install
   cp .env.example .env    # EXPO_PUBLIC_SPOTIFY_CLIENT_ID değerini yaz
   ```
3. Uygulamayı başlat:
   ```sh
   npm start               # ya da: npm run ios / npm run android / npm run web
   ```
4. Uygulama açılınca konsola `SPOTIFY REDIRECT URI: ...` satırını yazar. Bu adresi Dashboard'da uygulamanın ayarlarındaki **Redirect URIs** listesine ekle (geliştirme derlemesinde `spotifystats://callback`).
5. Spotify uygulaman geliştirme modundayken yalnızca Dashboard'daki **User Management** listesine eklenen hesaplar giriş yapabilir. Kendi hesabını oraya ekle.

## Proje yapısı

```
App.tsx                  giriş noktası
src/auth/spotifyAuth.ts  PKCE ile Spotify girişi ve token alma
src/services/spotify.ts  Spotify Web API istekleri, izinler (scopes)
src/storage/session.ts   oturumu SecureStore'da saklama
src/screens/HomeScreen.tsx  giriş ekranı ve dinleme panosu
src/types/spotify.ts     API türleri
```

## Durum

Erken aşama bir prototip, tek ekrandan oluşuyor. Sıradaki adımlar:

- Erişim süresi dolunca (1 saat) yeniden giriş istemek yerine `refresh_token` ile oturumu yenilemek
- PKCE doğrulayıcısını `Math.random` yerine kriptografik rastgele sayıyla (`expo-crypto`) üretmek
- En çok dinlenenler için zaman aralığı seçimi (4 hafta / 6 ay / tüm zamanlar)
- Arayüz dilini tek dile toplamak (şu an Türkçe ve İngilizce karışık)

## Lisans

[MIT](LICENSE). Spotify ile bağlantılı değildir. Veriler [Spotify Web API](https://developer.spotify.com/documentation/web-api) üzerinden alınır.
