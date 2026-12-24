package uz.mybudget.pay;

import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.net.Uri;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Очередь и журнал уведомлений (SQLite) и настройки. Всё хранится только на этом телефоне. */
final class Store extends SQLiteOpenHelper {
    static final int WAIT = 0, SENT = 1, SKIP = 2, BAD = 3;
    static final long NEAR = 3 * 60 * 1000L, KEEP = 30L * 24 * 3600 * 1000;

    static final class Item {
        String id, pkg, app, title, text, key;
        long t, when;
        int st;
    }

    private static Store one;
    private final SharedPreferences p;

    static synchronized Store get(Context c) {
        if (one == null) one = new Store(c.getApplicationContext());
        return one;
    }

    private Store(Context c) {
        super(c, "pay.db", null, 1);
        p = c.getSharedPreferences("cfg", Context.MODE_PRIVATE);
    }

    @Override public void onCreate(SQLiteDatabase d) {
        d.execSQL("CREATE TABLE n(id TEXT PRIMARY KEY, pkg TEXT, app TEXT, title TEXT, text TEXT, k TEXT, w INTEGER, h TEXT, t INTEGER, st INTEGER)");
        d.execSQL("CREATE INDEX n_t ON n(t)");
    }

    @Override public void onUpgrade(SQLiteDatabase d, int a, int b) {}

    /* ---------- очередь ---------- */

    /** false — такое уведомление уже есть (Google Кошелёк присылает одно и то же 2–3 раза) */
    synchronized boolean add(Item x) {
        SQLiteDatabase d = getWritableDatabase();
        String h = hash(x.pkg + "\n" + x.title + "\n" + x.text);
        Cursor c = d.rawQuery("SELECT 1 FROM n WHERE h=? AND (abs(t-" + x.t + ")<=" + NEAR
                + " OR (w>0 AND w=" + x.when + " AND k=?)) LIMIT 1", new String[]{h, x.key == null ? "" : x.key});
        boolean dup = c.moveToFirst();
        c.close();
        if (dup) return false;
        // постоянный номер: повторная отправка того же уведомления не создаст вторую оплату
        x.id = "n" + Long.toString(x.t, 36) + h.substring(0, 10);
        ContentValues v = new ContentValues();
        v.put("id", x.id);
        v.put("pkg", x.pkg);
        v.put("app", x.app);
        // пропущенное не хранится: там может быть код или личное
        v.put("title", x.st == SKIP ? "" : x.title);
        v.put("text", x.st == SKIP ? "" : x.text);
        v.put("k", x.key == null ? "" : x.key);
        v.put("w", x.when);
        v.put("h", h);
        v.put("t", x.t);
        v.put("st", x.st);
        d.insertWithOnConflict("n", null, v, SQLiteDatabase.CONFLICT_IGNORE);
        d.delete("n", "t<" + (System.currentTimeMillis() - KEEP), null);
        return true;
    }

    synchronized void state(String id, int st) {
        ContentValues v = new ContentValues();
        v.put("st", st);
        getWritableDatabase().update("n", v, "id=?", new String[]{id});
    }

    List<Item> waiting() { return list("st=" + WAIT, "t ASC", 200); }

    List<Item> last(int n) { return list("1", "t DESC", n); }

    private synchronized List<Item> list(String where, String order, int n) {
        List<Item> r = new ArrayList<Item>();
        Cursor c = getReadableDatabase().rawQuery("SELECT id,pkg,app,title,text,t,st FROM n WHERE " + where + " ORDER BY " + order + " LIMIT " + n, null);
        while (c.moveToNext()) {
            Item x = new Item();
            x.id = c.getString(0); x.pkg = c.getString(1); x.app = c.getString(2); x.title = c.getString(3);
            x.text = c.getString(4); x.t = c.getLong(5); x.st = c.getInt(6);
            r.add(x);
        }
        c.close();
        return r;
    }

    static String hash(String s) {
        try {
            byte[] b = MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8"));
            StringBuilder r = new StringBuilder();
            for (byte x : b) r.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
            return r.toString();
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    /* ---------- подключение ---------- */

    String base() { return p.getString("base", ""); }
    String key() { return p.getString("key", ""); }
    long since() { return p.getLong("since", 0); }
    boolean linked() { return !base().isEmpty(); }

    void link(String base, String key) {
        SharedPreferences.Editor e = p.edit().putString("base", base).putString("key", key).putString("err", "");
        if (since() == 0) e.putLong("since", System.currentTimeMillis());
        e.apply();
    }

    /** {адрес, ключ} из адреса «https://…/notif?key=…» или null */
    static String[] parse(String s) {
        if (s == null) return null;
        try {
            Uri u = Uri.parse(s.trim());
            String k = u.getQueryParameter("key");
            if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getHost().isEmpty() || u.getUserInfo() != null
                    || !"/notif".equals(u.getPath()) || k == null || !k.matches("[\\x21-\\x7e]{16,200}")) return null;
            return new String[]{"https://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : ""), k};
        } catch (Exception e) { return null; }
    }

    String err() { return p.getString("err", ""); }
    void err(String s) { p.edit().putString("err", s).apply(); }

    /* ---------- выбор приложений ---------- */

    boolean uses(String pkg, String label) {
        if (set("on").contains(pkg)) return true;
        return !set("off").contains(pkg) && Rules.looksPay(pkg, label);
    }

    synchronized void use(String pkg, boolean yes) {
        Set<String> on = set("on"), off = set("off"), seen = set("seen");
        on.remove(pkg); off.remove(pkg); seen.remove(pkg);
        (yes ? on : off).add(pkg);
        p.edit().putStringSet("on", on).putStringSet("off", off).putStringSet("seen", seen).apply();
    }

    /** сумма замечена в невыбранном приложении: запоминаем только его имя, без текста */
    synchronized void seen(String pkg) {
        Set<String> s = set("seen");
        if (!set("off").contains(pkg) && s.size() < 20 && s.add(pkg)) p.edit().putStringSet("seen", s).apply();
    }

    Set<String> set(String k) { return new HashSet<String>(p.getStringSet(k, new HashSet<String>())); }
}
