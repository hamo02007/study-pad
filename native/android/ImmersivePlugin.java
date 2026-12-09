package com.m7mdov.studypad;

import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** ملء الشاشة + تحديد منطقة الكتابة لفلتر راحة الإيد */
@CapacitorPlugin(name = "Immersive")
public class ImmersivePlugin extends Plugin {

    @PluginMethod
    public void enter(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Window w = getActivity().getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsetsCompat.Type.systemBars());
            call.resolve();
        });
    }

    @PluginMethod
    public void exit(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Window w = getActivity().getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            c.show(WindowInsetsCompat.Type.systemBars());
            call.resolve();
        });
    }

    private static float[] rect(JSONArray a, int[] off) {
        if (a == null || a.length() < 4) return null;
        try {
            return new float[] {
                (float) a.getDouble(0) + off[0], (float) a.getDouble(1) + off[1],
                (float) a.getDouble(2) + off[0], (float) a.getDouble(3) + off[1]
            };
        } catch (Exception e) { return null; }
    }

    /** الإحداثيات جاية من الـ JS بالبكسل الحقيقي نسبةً للـ WebView */
    @PluginMethod
    public void setZones(PluginCall call) {
        final boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        final JSArray vp = call.getArray("vp");
        final JSArray fo = call.getArray("focus");
        final JSArray al = call.getArray("allow");
        getActivity().runOnUiThread(() -> {
            int[] off = new int[2];
            try { getBridge().getWebView().getLocationInWindow(off); } catch (Exception e) { off[0] = 0; off[1] = 0; }
            float[][] allow = new float[0][];
            if (al != null) {
                java.util.ArrayList<float[]> list = new java.util.ArrayList<>();
                for (int i = 0; i < al.length(); i++) {
                    float[] r = rect(al.optJSONArray(i), off);
                    if (r != null) list.add(r);
                }
                allow = list.toArray(new float[0][]);
            }
            TouchZones.set(active, rect(vp, off), rect(fo, off), allow);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("active", TouchZones.active);
            call.resolve(ret);
        });
    }
}
