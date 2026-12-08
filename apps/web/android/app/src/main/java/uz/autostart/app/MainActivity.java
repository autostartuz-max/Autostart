package uz.autostart.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  /** Ilovaning o'z plaginlari (npm paket emas) — super.onCreate dan OLDIN ro'yxatdan o'tadi */
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(FaslIkonaPlugin.class); // fasliy ilova belgisi
    registerPlugin(XavfsizEkranPlugin.class); // video paytida ekran yozuvi/skrinshot taqiqi
    registerPlugin(ToliqEkranPlugin.class); // simulyator: to'liq ekran
    super.onCreate(savedInstanceState);
  }

  /**
   * Ilova o'z o'lchamini O'ZI belgilaydi.
   *
   * NIMA UCHUN: Android WebView matnni telefon sozlamasidagi shrift
   * o'lchamiga ko'paytiradi. Telefonda kattaroq shrift tanlangan bo'lsa,
   * savol variantlari va raqam tugmalari saytdagidan kattaroq chiqadi —
   * ekranga sig'may qoladi. `setTextZoom(100)` shu ko'paytirishni
   * o'chiradi; o'quvchi shriftni ilovaning O'Z sozlamalaridan
   * (Sozlamalar → Shrift) o'zgartiradi.
   */
  @Override
  public void onStart() {
    super.onStart();

    if (getBridge() != null && getBridge().getWebView() != null) {
      getBridge().getWebView().getSettings().setTextZoom(100);
    }
  }
}
