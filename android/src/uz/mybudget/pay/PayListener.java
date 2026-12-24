package uz.mybudget.pay;

import android.app.Notification;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Ловит уведомления выбранных приложений; те, где есть сумма, кладёт в очередь на отправку. */
public class PayListener extends NotificationListenerService {
    static volatile boolean live;
    private final ExecutorService ex = Executors.newSingleThreadExecutor();

    @Override public void onListenerConnected() {
        live = true;
        // пока сервис был выключен, оплата могла остаться в шторке; повторы отсеет Store.add()
        StatusBarNotification[] a = null;
        try { a = getActiveNotifications(); } catch (RuntimeException e) { /* сервис только что отключили */ }
        if (a != null) for (StatusBarNotification n : a) onNotificationPosted(n);
        Sender.changed();
        Sender.kick(this);
    }

    @Override public void onListenerDisconnected() { live = false; Sender.changed(); }

    @Override public void onDestroy() { live = false; ex.shutdown(); super.onDestroy(); }

    @Override public void onNotificationPosted(final StatusBarNotification n) {
        if (n == null || ex.isShutdown()) return;
        final Context c = getApplicationContext();
        ex.execute(new Runnable() {
            @Override public void run() { if (take(c, n)) Sender.kick(c); }
        });
    }

    /** true — уведомление поставлено в очередь */
    static boolean take(Context c, StatusBarNotification n) {
        Store s = Store.get(c);
        Notification f = n.getNotification();
        if (!s.linked() || f == null || n.isOngoing() || n.getPostTime() < s.since() || c.getPackageName().equals(n.getPackageName())) return false;
        Bundle e = f.extras;
        Store.Item x = new Store.Item();
        x.title = Rules.line(e.getCharSequence(Notification.EXTRA_TITLE));
        String text = Rules.clean(e.getCharSequence(Notification.EXTRA_TEXT)), big = Rules.clean(e.getCharSequence(Notification.EXTRA_BIG_TEXT));
        x.text = big.length() > text.length() ? big : text;
        if (x.text.length() > 1500) x.text = x.text.substring(0, 1500);
        String all = x.title + "\n" + x.text;
        if (all.trim().isEmpty()) return false;
        x.pkg = n.getPackageName();
        String label = label(c, x.pkg);
        boolean sum = Rules.hasSum(all);
        if (!s.uses(x.pkg, label)) {
            if (sum && !Rules.isCode(all)) { s.seen(x.pkg); Sender.changed(); }
            return false;
        }
        String sub = Rules.line(e.getCharSequence("android.substName"));   // сервисы Google шлют от имени Кошелька
        x.app = sub.isEmpty() ? label : sub;
        x.key = n.getKey();
        x.when = f.when;
        x.t = n.getPostTime();
        x.st = sum && !Rules.isCode(all) ? Store.WAIT : Store.SKIP;
        boolean added = s.add(x);
        Sender.changed();
        return added && x.st == Store.WAIT;
    }

    static String label(Context c, String pkg) {
        PackageManager m = c.getPackageManager();
        try { return Rules.line(m.getApplicationLabel(m.getApplicationInfo(pkg, 0))); } catch (PackageManager.NameNotFoundException e) { return pkg; }
    }
}
