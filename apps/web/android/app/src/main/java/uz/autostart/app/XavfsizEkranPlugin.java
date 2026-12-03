package uz.autostart.app;

import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Video himoyasi (2026-12-03, @Hisobchi: "video sharhlarni ko'chirib bo'lmas qilib"). Video ochiq turganda oynaga
 * FLAG_SECURE qo'yiladi: ekranni yozib olish va skrinshot qora chiqadi, "so'nggi ilovalar" ro'yxatida ham ko'rinmaydi.
 * JS (ilova/xavfsizEkran.ts) video oynasi ochilganda yoqadi, yopilganda o'chiradi — qolgan ekranlarda skrinshot mumkin.
 */
@CapacitorPlugin(name = "XavfsizEkran")
public class XavfsizEkranPlugin extends Plugin {

  @PluginMethod
  public void ornat(PluginCall call) {
    final boolean yoq = Boolean.TRUE.equals(call.getBoolean("yoq", false));
    getActivity().runOnUiThread(() -> {
      if (yoq) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
      else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
      call.resolve();
    });
  }
}
