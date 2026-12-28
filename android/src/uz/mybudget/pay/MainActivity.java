package uz.mybudget.pay;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

/** Единственный экран: состояние, четыре шага настройки, проверка, журнал. */
public class MainActivity extends Activity implements Runnable {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable draw = new Runnable() { @Override public void run() { if (!isFinishing()) render(); } };
    private LinearLayout box;
    private int bg, card, fg, muted, accent, onAccent, warn, line;
    private Store s;

    private abstract static class Tap implements View.OnClickListener {
        abstract void go();
        @Override public final void onClick(View v) { go(); }
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        s = Store.get(this);
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        bg = dark ? 0xFF111315 : 0xFFF4F5F7;
        card = dark ? 0xFF1C1F22 : 0xFFFFFFFF;
        fg = dark ? 0xFFF1F3F4 : 0xFF16191C;
        muted = dark ? 0xFFA3ABB2 : 0xFF5E676F;
        accent = dark ? 0xFF35C79A : 0xFF0B7A5E;
        onAccent = dark ? 0xFF06281E : 0xFFFFFFFF;
        warn = dark ? 0xFFFFB35C : 0xFFA85400;
        line = dark ? 0xFF33383D : 0xFFDDE1E5;
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(16), dp(12), dp(16), dp(32));
        ScrollView sc = new ScrollView(this);
        sc.setBackgroundColor(bg);
        sc.setFitsSystemWindows(true);
        sc.addView(box);
        setContentView(sc);
        if (b == null) fromLink(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); fromLink(i); }

    @Override protected void onResume() {
        super.onResume();
        Sender.onChange = this;
        if (access() && !PayListener.live) NotificationListenerService.requestRebind(new ComponentName(this, PayListener.class));
        render();
        if (!s.waiting().isEmpty()) Sender.kick(this);
    }

    @Override protected void onPause() { Sender.onChange = null; super.onPause(); }

    /** очередь изменилась (вызывается из фоновых потоков) */
    @Override public void run() { ui.removeCallbacks(draw); ui.postDelayed(draw, 150); }

    /* ---------- экран ---------- */

    private void render() {
        box.removeAllViews();
        boolean linked = s.linked(), access = access(), power = power();
        int wait = s.waiting().size();
        String err = s.err();

        TextView h = text(box, "Оплаты в Бюджет", 26, fg, true);
        h.setPadding(dp(4), dp(8), 0, dp(4));

        LinearLayout c = card();
        boolean ok = linked && access;
        if (!ok) {
            text(c, "Настройка не закончена", 19, warn, true);
            text(c, !linked ? "Начните с шага 1: подключите «Бюджет»." : "Остался шаг 2: разрешите доступ к уведомлениям.", 15, muted, false);
        } else if (wait > 0) {
            text(c, "Ждут отправки: " + wait, 19, warn, true);
            text(c, (err.isEmpty() ? "Отправляю…" : err + ".") + " Ничего не потеряется: отправлю, как только получится.", 15, muted, false);
            button(c, "Отправить сейчас", false, new Tap() { void go() { toast("Отправляю…"); Sender.kick(MainActivity.this); } });
        } else {
            text(c, "Всё работает", 19, accent, true);
            text(c, "Оплаты из уведомлений уходят в «Бюджет» сами. Открывать это приложение не нужно.", 15, muted, false);
        }

        c = card();
        step(c, linked, "1. Подключить «Бюджет»", linked ? "Подключено: " + s.base().replace("https://", "")
                : "В «Бюджете»: Настройки → Сервер и чеки → Оплаты картой → «Подключить». Или скопируйте там адрес и вставьте его здесь.");
        button(c, linked ? "Изменить адрес" : "Вставить адрес", !linked, new Tap() { void go() { askAddress(); } });
        rule(c);
        step(c, access, "2. Доступ к уведомлениям", access ? "Разрешён" : "Включите «Оплаты в Бюджет» в списке. Если телефон пишет «Настройка с ограниченным доступом»: "
                + "«О приложении» → три точки вверху справа → «Разрешить настройки с ограниченным доступом», потом вернитесь к этому шагу.");
        if (!access) {
            button(c, "Разрешить", linked, new Tap() { void go() { openAccess(); } });
            button(c, "О приложении", false, new Tap() { void go() { open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self())); } });
        }
        rule(c);
        step(c, power, "3. Работа в фоне", power ? "Разрешена" : "Чтобы телефон не «усыпил» приложение.");
        if (!power) button(c, "Разрешить", linked && access, new Tap() { void go() { open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, self())); } });
        rule(c);
        final Map<String, String> apps = apps();
        StringBuilder on = new StringBuilder();
        for (Map.Entry<String, String> a : apps.entrySet()) if (s.uses(a.getValue(), name(a.getKey()))) on.append(on.length() > 0 ? ", " : "").append(name(a.getKey()));
        step(c, on.length() > 0, "4. Откуда брать оплаты", on.length() > 0 ? on.toString() : "Не выбрано ни одного приложения.");
        button(c, "Выбрать приложения", on.length() == 0, new Tap() { void go() { chooseApps(apps); } });

        List<String> seen = new ArrayList<String>(s.set("seen"));
        if (!seen.isEmpty()) {
            c = card();
            text(c, "Суммы есть и в других приложениях", 17, fg, true);
            text(c, "Они не отправляются. Добавьте, если отсюда приходят уведомления об оплате.", 15, muted, false);
            for (final String pkg : seen) {
                final String nm = PayListener.label(this, pkg);
                button(c, "Добавить: " + nm, false, new Tap() { void go() { s.use(pkg, true); toast("Добавлено: " + nm); render(); } });
            }
            button(c, "Не добавлять", false, new Tap() { void go() { for (String x : s.set("seen")) s.use(x, false); render(); } });
        }

        if (linked) {
            c = card();
            text(c, "Проверка", 17, fg, true);
            text(c, "Отправит в «Бюджет» тестовую оплату 1 000 сум. Потом удалите её там.", 15, muted, false);
            button(c, "Отправить тест", false, new Tap() { void go() { test(); } });
        }

        c = card();
        text(c, "Журнал", 17, fg, true);
        List<Store.Item> l = s.last(50);
        if (l.isEmpty()) text(c, "Пока пусто. Здесь будет каждое уведомление из выбранных приложений.", 15, muted, false);
        SimpleDateFormat f = new SimpleDateFormat("dd.MM, HH:mm", new Locale("ru"));
        for (Store.Item x : l) {
            rule(c);
            text(c, f.format(new Date(x.t)) + " · " + x.app, 13, muted, false);
            if (x.st != Store.SKIP) text(c, x.title.isEmpty() ? x.text : x.title + "\n" + x.text, 15, fg, false);
            String st = x.st == Store.SENT ? "Отправлено" : x.st == Store.WAIT ? "Ждёт отправки" : x.st == Store.BAD ? "Сервер не принял" : "Не отправлено: нет суммы или это код";
            text(c, st, 13, x.st == Store.SENT ? accent : x.st == Store.SKIP ? muted : warn, true);
        }
        text(box, "Журнал хранится только на телефоне, 30 дней. Версия " + version(), 13, muted, false).setPadding(dp(4), dp(14), 0, 0);
    }

    /* ---------- шаги ---------- */

    private void fromLink(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"budgetpay".equals(u.getScheme())) return;
        i.setData(null);
        confirmLink(u.getQueryParameter("u"));
    }

    private void askAddress() {
        final EditText e = new EditText(this);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        e.setHint("https://…/notif?key=…");
        ClipboardManager m = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData d = m == null ? null : m.getPrimaryClip();
        if (d != null && d.getItemCount() > 0) {
            String t = String.valueOf(d.getItemAt(0).coerceToText(this)).trim();
            if (Store.parse(t) != null) e.setText(t);
        }
        LinearLayout w = new LinearLayout(this);
        w.setPadding(dp(20), dp(8), dp(20), 0);
        w.addView(e, new LinearLayout.LayoutParams(-1, -2));
        new AlertDialog.Builder(this).setTitle("Адрес из «Бюджета»").setView(w).setNegativeButton("Отмена", null)
                .setPositiveButton("Подключить", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface q, int n) { link(e.getText().toString()); }
                }).show();
    }

    /** ссылку может открыть любой сайт, поэтому адрес показываем и спрашиваем */
    private void confirmLink(final String a) {
        String[] r = Store.parse(a);
        if (r == null) { toast("В ссылке нет адреса «Бюджета»"); return; }
        new AlertDialog.Builder(this).setTitle("Подключить «Бюджет»?")
                .setMessage("Уведомления об оплатах будут уходить на адрес:\n\n" + r[0].replace("https://", "") + "\n\nПодтверждайте, только если это ваш «Бюджет».")
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Подключить", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface q, int n) { link(a); }
                }).show();
    }

    private void link(String a) {
        final String[] r = Store.parse(a);
        if (r == null) { alert("Это не тот адрес", "Нужен адрес из «Бюджета»: он начинается с https:// и содержит /notif?key="); return; }
        toast("Проверяю…");
        new Thread(new Runnable() {
            @Override public void run() {
                String e;
                try {
                    Sender.Answer x = Sender.call(r[0] + "/sync/ver", r[1], null);
                    e = x.code == 200 && x.json != null ? null : Sender.explain(x);
                } catch (IOException q) { e = "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз"; }
                final String err = e;
                ui.post(new Runnable() {
                    @Override public void run() {
                        if (isFinishing()) return;
                        if (err != null) { alert("Не подключилось", err); return; }
                        s.link(r[0], r[1]);
                        toast("Подключено");
                        Sender.kick(MainActivity.this);
                        render();
                    }
                });
            }
        }).start();
    }

    private void test() {
        Store.Item x = new Store.Item();
        x.pkg = getPackageName(); x.app = "Проверка"; x.title = "Тест Бюджета"; x.text = "Покупка 1 000 UZS. Магазин: Тест Бюджета";
        x.t = System.currentTimeMillis(); x.st = Store.WAIT;
        if (!s.add(x)) { toast("Тест уже отправлен. Повторить можно через 3 минуты"); return; }
        toast("Отправляю…");
        Sender.kick(this);
        render();
    }

    private void openAccess() {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                        Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(this, PayListener.class).flattenToString()));
                return;
            } catch (RuntimeException e) { /* нет такого экрана — откроем общий список */ }
        }
        open(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }

    private void chooseApps(Map<String, String> apps) {
        final int n = apps.size();
        final String[] names = new String[n], pkgs = new String[n];
        final boolean[] on = new boolean[n], was = new boolean[n];
        List<Map.Entry<String, String>> l = new ArrayList<Map.Entry<String, String>>(apps.entrySet());
        Collections.sort(l, new Comparator<Map.Entry<String, String>>() {   // выбранные — сверху
            @Override public int compare(Map.Entry<String, String> a, Map.Entry<String, String> b) {
                return (s.uses(b.getValue(), name(b.getKey())) ? 1 : 0) - (s.uses(a.getValue(), name(a.getKey())) ? 1 : 0);
            }
        });
        for (int i = 0; i < n; i++) {
            names[i] = name(l.get(i).getKey());
            pkgs[i] = l.get(i).getValue();
            on[i] = was[i] = s.uses(pkgs[i], names[i]);
        }
        new AlertDialog.Builder(this).setTitle("Откуда брать оплаты")
                .setMultiChoiceItems(names, on, new DialogInterface.OnMultiChoiceClickListener() {
                    @Override public void onClick(DialogInterface d, int i, boolean v) { on[i] = v; }
                })
                .setNegativeButton("Отмена", null)
                .setPositiveButton("Готово", new DialogInterface.OnClickListener() {
                    @Override public void onClick(DialogInterface d, int w) {
                        for (int i = 0; i < n; i++) if (on[i] != was[i]) s.use(pkgs[i], on[i]);
                        render();
                    }
                }).show();
    }

    /** «имя \0 пакет» → пакет, по алфавиту */
    private Map<String, String> apps() {
        Map<String, String> r = new TreeMap<String, String>(String.CASE_INSENSITIVE_ORDER);
        for (ResolveInfo x : getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String pkg = x.activityInfo.packageName;
            if (!pkg.equals(getPackageName())) r.put(PayListener.label(this, pkg) + "\0" + pkg, pkg);
        }
        return r;
    }

    private static String name(String k) { return k.substring(0, k.indexOf('\0')); }

    private boolean access() {
        String l = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        if (l != null) for (String x : l.split(":")) {
            ComponentName c = ComponentName.unflattenFromString(x);
            if (c != null && getPackageName().equals(c.getPackageName())) return true;
        }
        return false;
    }

    private boolean power() {
        PowerManager m = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return m != null && m.isIgnoringBatteryOptimizations(getPackageName());
    }

    private String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }

    /* ---------- детали ---------- */

    private Uri self() { return Uri.fromParts("package", getPackageName(), null); }

    private void open(Intent i) {
        try { startActivity(i); } catch (ActivityNotFoundException e) { alert("Не открылось", "Откройте этот раздел вручную в настройках телефона."); }
    }

    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_SHORT).show(); }

    private void alert(String t, String m) { new AlertDialog.Builder(this).setTitle(t).setMessage(m).setPositiveButton("Понятно", null).show(); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(16));
        GradientDrawable g = new GradientDrawable();
        g.setColor(card);
        g.setCornerRadius(dp(16));
        c.setBackground(g);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(12);
        box.addView(c, p);
        return c;
    }

    private TextView text(ViewGroup to, String t, int sp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(sp);
        v.setTextColor(color);
        v.setLineSpacing(0, 1.12f);
        if (bold) v.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(3);
        to.addView(v, p);
        return v;
    }

    private void step(LinearLayout c, boolean done, String t, String sub) {
        text(c, (done ? "✓  " : "") + t, 17, done ? accent : fg, true);
        text(c, sub, 15, muted, false);
    }

    private void rule(LinearLayout c) {
        View v = new View(this);
        v.setBackgroundColor(line);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, Math.max(1, dp(1)));
        p.topMargin = dp(14);
        p.bottomMargin = dp(10);
        c.addView(v, p);
    }

    private void button(LinearLayout c, String t, boolean main, Tap a) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setGravity(Gravity.CENTER);
        b.setTextColor(main ? onAccent : accent);
        b.setStateListAnimator(null);
        b.setMinHeight(dp(48));
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(main ? accent : 0);
        if (!main) g.setStroke(dp(1), line);
        b.setBackground(g);
        b.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.topMargin = dp(10);
        c.addView(b, p);
        b.setOnClickListener(a);
    }
}
