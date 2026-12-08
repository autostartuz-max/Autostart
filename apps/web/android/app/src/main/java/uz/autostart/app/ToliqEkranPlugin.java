package uz.autostart.app;

import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * To'liq ekran (2026-12-08, simulyator): holat qatori va pastki tugmalar yashirinadi, ekran o'chib qolmaydi. Chetdan surilsa
 * chiziqlar vaqtincha ko'rinadi. JS (ilova/toliqEkran.ts) oyna ochilganda yoqadi, yopilganda o'chiradi.
 */
@CapacitorPlugin(name = "ToliqEkran")
public class ToliqEkranPlugin extends Plugin {

  @PluginMethod
  public void ornat(PluginCall call) {
    final boolean yoq = Boolean.TRUE.equals(call.getBoolean("yoq", false));
    getActivity().runOnUiThread(() -> {
      Window oyna = getActivity().getWindow();
      WindowInsetsControllerCompat chiziqlar = WindowCompat.getInsetsController(oyna, oyna.getDecorView());
      if (yoq) {
        chiziqlar.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        chiziqlar.hide(WindowInsetsCompat.Type.systemBars());
        oyna.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      } else {
        chiziqlar.show(WindowInsetsCompat.Type.systemBars());
        oyna.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      }
      call.resolve();
    });
  }
}
