package com.m7mdov.studypad;

import android.os.Bundle;
import android.view.MotionEvent;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ImmersivePlugin.class);
        super.onCreate(savedInstanceState);
    }

    /**
     * فلتر راحة الإيد: في وضع منطقة الكتابة، أي لمسة بتبدأ في المساحة المعتمة
     * بره المستطيل بتتشال من الحدث قبل ما توصل للتطبيق خالص، كأنها مش موجودة.
     */
    @Override
    public boolean dispatchTouchEvent(MotionEvent ev) {
        MotionEvent f;
        try {
            f = TouchZones.filter(ev);
        } catch (Throwable t) {
            f = ev;   // لو حصل أي خطأ، اللمس يشتغل عادي
        }
        if (f == null) return true;               // حدث يخص راحة الإيد بس → اتشال
        boolean r = super.dispatchTouchEvent(f);
        if (f != ev) f.recycle();
        return r;
    }
}
