package com.m7mdov.studypad;

import android.view.MotionEvent;
import java.util.HashSet;
import java.util.Set;

/** بيشيل اللمسات اللي بتبدأ في المساحة المعتمة بره منطقة الكتابة */
public final class TouchZones {
    private TouchZones() {}

    // كل الإحداثيات بإحداثيات النافذة (بكسل حقيقي)
    static volatile boolean active = false;
    static volatile float[] viewport = null;   // l, t, r, b
    static volatile float[] focus = null;      // منطقة الكتابة + مساحة المقابض
    static volatile float[][] allow = new float[0][];   // زر الأدوات، اللوحة، القوائم

    private static final Set<Integer> allowed = new HashSet<>();
    private static final Set<Integer> blocked = new HashSet<>();
    private static long allowedDownTime = 0;
    private static boolean allowedStreamOpen = false;

    static void set(boolean a, float[] vp, float[] fo, float[][] al) {
        viewport = vp; focus = fo; allow = al == null ? new float[0][] : al;
        active = a && vp != null && fo != null;
    }

    private static boolean in(float[] r, float x, float y) {
        return r != null && r.length >= 4 && x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
    }

    private static boolean shouldBlock(float x, float y) {
        if (!active) return false;
        if (!in(viewport, x, y)) return false;      // الشريط اللي فوق وغيره → عادي
        if (in(focus, x, y)) return false;          // جوه منطقة الكتابة
        float[][] al = allow;
        for (float[] r : al) if (in(r, x, y)) return false;
        return true;                                // المساحة المعتمة → راحة إيد
    }

    static MotionEvent filter(MotionEvent ev) {
        final int am = ev.getActionMasked();
        final int ai = ev.getActionIndex();
        final int pid = ev.getPointerId(ai);

        if (am == MotionEvent.ACTION_DOWN) {
            allowed.clear(); blocked.clear(); allowedStreamOpen = false;
        }
        if (am == MotionEvent.ACTION_DOWN || am == MotionEvent.ACTION_POINTER_DOWN) {
            if (shouldBlock(ev.getX(ai), ev.getY(ai))) blocked.add(pid); else allowed.add(pid);
        }

        // مفيش راحة إيد في الحدث ده → يعدّي زي ما هو
        boolean anyBlocked = false;
        for (int i = 0; i < ev.getPointerCount(); i++) {
            if (blocked.contains(ev.getPointerId(i))) { anyBlocked = true; break; }
        }
        if (!anyBlocked) {
            if (am == MotionEvent.ACTION_DOWN) { allowedStreamOpen = true; allowedDownTime = ev.getDownTime(); }
            cleanup(am, pid);
            return ev;
        }

        // اللمسات المسموحة الموجودة في الحدث
        int n = 0;
        int[] idx = new int[ev.getPointerCount()];
        for (int i = 0; i < ev.getPointerCount(); i++) {
            if (allowed.contains(ev.getPointerId(i))) idx[n++] = i;
        }

        int newAction;
        boolean isMove = false;
        switch (am) {
            case MotionEvent.ACTION_DOWN:
            case MotionEvent.ACTION_POINTER_DOWN:
                if (blocked.contains(pid)) { cleanup(am, pid); return null; }
                if (n == 1 || !allowedStreamOpen) {
                    newAction = MotionEvent.ACTION_DOWN;
                    allowedDownTime = ev.getEventTime();
                    allowedStreamOpen = true;
                    // لو فيه أكتر من لمسة مسموحة والسلسلة لسه بتبدأ، ابعت اللمسة دي بس
                    if (n > 1) { idx = new int[]{ ai }; n = 1; }
                } else {
                    newAction = MotionEvent.ACTION_POINTER_DOWN | (indexOf(idx, n, ai) << MotionEvent.ACTION_POINTER_INDEX_SHIFT);
                }
                break;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_POINTER_UP:
                if (blocked.contains(pid) || !allowedStreamOpen) { cleanup(am, pid); return null; }
                if (n <= 1) { newAction = MotionEvent.ACTION_UP; allowedStreamOpen = false; }
                else newAction = MotionEvent.ACTION_POINTER_UP | (indexOf(idx, n, ai) << MotionEvent.ACTION_POINTER_INDEX_SHIFT);
                break;
            case MotionEvent.ACTION_MOVE:
                if (n == 0 || !allowedStreamOpen) return null;
                newAction = MotionEvent.ACTION_MOVE; isMove = true;
                break;
            case MotionEvent.ACTION_CANCEL:
                if (n == 0 || !allowedStreamOpen) { cleanup(am, pid); return null; }
                newAction = MotionEvent.ACTION_CANCEL; allowedStreamOpen = false;
                break;
            default:
                return ev;
        }
        if (n == 0) { cleanup(am, pid); return null; }

        MotionEvent.PointerProperties[] pp = new MotionEvent.PointerProperties[n];
        MotionEvent.PointerCoords[] pc = new MotionEvent.PointerCoords[n];
        for (int k = 0; k < n; k++) {
            pp[k] = new MotionEvent.PointerProperties();
            ev.getPointerProperties(idx[k], pp[k]);
            pc[k] = new MotionEvent.PointerCoords();
        }
        int hs = isMove ? ev.getHistorySize() : 0;
        long firstTime;
        if (hs > 0) {
            for (int k = 0; k < n; k++) ev.getHistoricalPointerCoords(idx[k], 0, pc[k]);
            firstTime = ev.getHistoricalEventTime(0);
        } else {
            for (int k = 0; k < n; k++) ev.getPointerCoords(idx[k], pc[k]);
            firstTime = ev.getEventTime();
        }
        MotionEvent out = MotionEvent.obtain(
                allowedDownTime, firstTime, newAction, n, pp, pc,
                ev.getMetaState(), ev.getButtonState(), ev.getXPrecision(), ev.getYPrecision(),
                ev.getDeviceId(), ev.getEdgeFlags(), ev.getSource(), ev.getFlags());
        if (hs > 0) {
            for (int h = 1; h < hs; h++) {
                for (int k = 0; k < n; k++) ev.getHistoricalPointerCoords(idx[k], h, pc[k]);
                out.addBatch(ev.getHistoricalEventTime(h), pc, ev.getMetaState());
            }
            for (int k = 0; k < n; k++) ev.getPointerCoords(idx[k], pc[k]);
            out.addBatch(ev.getEventTime(), pc, ev.getMetaState());
        }
        cleanup(am, pid);
        return out;
    }

    private static int indexOf(int[] idx, int n, int v) {
        for (int k = 0; k < n; k++) if (idx[k] == v) return k;
        return 0;
    }

    private static void cleanup(int am, int pid) {
        if (am == MotionEvent.ACTION_UP || am == MotionEvent.ACTION_CANCEL) {
            allowed.clear(); blocked.clear(); allowedStreamOpen = false;
        } else if (am == MotionEvent.ACTION_POINTER_UP) {
            allowed.remove(pid); blocked.remove(pid);
        }
    }
}
