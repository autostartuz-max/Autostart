package uz.autostart.app;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.util.Log;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Fasliy ilova belgisi (2026-11-30, @Hisobchi: "Duolingo qishga moslashyapti, ilovani ham fasllarga qarab").
 *
 * AndroidManifest'dagi activity-alias'lardan (IkonaAsosiy, IkonaQish, IkonaKuz, IkonaBahor) bittasi yoqiq —
 * menyuda shuning belgisi va nomi ko'rinadi. JS faslni aytadi (ornat), almashtirish esa ilova FONGA o'tganda
 * (onStop) bajariladi: ochiq turgan ilovaning alias'ini o'chirish ba'zi telefonlarda uni yopib qo'yadi.
 * Fasl o'zgarmagan bo'lsa hech narsa qilinmaydi — yilda ~4 marta almashadi.
 */
@CapacitorPlugin(name = "FaslIkona")
public class FaslIkonaPlugin extends Plugin {

  private static final String[] ALIASLAR = { "IkonaAsosiy", "IkonaQish", "IkonaKuz", "IkonaBahor" };
  private String kutilayotgan = null;

  private static String aliasNomi(String fasl) {
    if ("qish".equals(fasl)) return "IkonaQish";
    if ("kuz".equals(fasl)) return "IkonaKuz";
    if ("bahor".equals(fasl)) return "IkonaBahor";
    return "IkonaAsosiy";
  }

  private ComponentName komponent(String alias) {
    String pkg = getContext().getPackageName();
    return new ComponentName(pkg, pkg + "." + alias);
  }

  /** Hozir yoqiq alias. Qo'lda hech biri yoqilmagan bo'lsa — manifestdagi standart (IkonaAsosiy) */
  private String joriy() {
    PackageManager pm = getContext().getPackageManager();
    for (String a : ALIASLAR) {
      if (pm.getComponentEnabledSetting(komponent(a)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return a;
    }
    return "IkonaAsosiy";
  }

  @PluginMethod
  public void ornat(PluginCall call) {
    String alias = aliasNomi(call.getString("fasl", ""));
    String hozir = joriy();
    kutilayotgan = alias.equals(hozir) ? null : alias;
    JSObject r = new JSObject();
    r.put("joriy", hozir);
    r.put("kutilmoqda", kutilayotgan);
    call.resolve(r);
  }

  @Override
  protected void handleOnStop() {
    super.handleOnStop();
    if (kutilayotgan == null) return;
    String alias = kutilayotgan;
    kutilayotgan = null;
    try {
      PackageManager pm = getContext().getPackageManager();
      // Avval yangisini yoqamiz, keyin qolganlarini o'chiramiz — menyuda bir lahza ham belgisiz qolmasin
      pm.setComponentEnabledSetting(komponent(alias), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
      for (String a : ALIASLAR) {
        if (!a.equals(alias)) {
          pm.setComponentEnabledSetting(komponent(a), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
      }
      Log.i("FaslIkona", "belgi almashdi: " + alias);
    } catch (Exception e) {
      Log.w("FaslIkona", "belgi almashmadi", e);
    }
  }
}
