package uz.mybudget.pay;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONException;
import org.json.JSONObject;

/** Отправка на сервер «Бюджета». Нет связи — уведомление остаётся в очереди, повторяет SendJob. */
final class Sender {
    static final int JOB = 1;
    static Runnable onChange;   // обновить экран, если он открыт

    static final class Answer { int code; JSONObject json; }

    private Sender() {}

    static void kick(final Context c) {
        final Context a = c.getApplicationContext();
        schedule(a);            // сначала задание: если систему выключат посреди отправки, оно останется
        new Thread(new Runnable() {
            @Override public void run() { if (flush(a)) schedule(a); }
        }, "send").start();
    }

    static void schedule(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null || js.getPendingJob(JOB) != null) return;
        js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, SendJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
                .setBackoffCriteria(60 * 1000L, JobInfo.BACKOFF_POLICY_LINEAR).build());
    }

    /** true — что-то осталось в очереди */
    static synchronized boolean flush(Context c) {
        Store s = Store.get(c);
        if (!s.linked()) return false;
        boolean left = false;
        for (Store.Item x : s.waiting()) {
            String err;
            try {
                Answer a = call(s.base() + "/notif", s.key(), body(x));
                if (a.code == 200 && a.json != null && a.json.optBoolean("ok")) { s.state(x.id, Store.SENT); s.err(""); changed(); continue; }
                if (a.code == 400 && a.json != null) { s.state(x.id, Store.BAD); changed(); continue; }
                err = explain(a);
            } catch (IOException e) { err = "Нет связи с сервером";
            } catch (JSONException e) { s.state(x.id, Store.BAD); continue; }
            s.err(err);
            left = true;
            break;              // сервер не принимает — остальные тоже подождут, порядок сохраняется
        }
        changed();
        return left;
    }

    static String explain(Answer a) {
        if (a.code == 401) return "Ключ не подходит — подключите «Бюджет» заново";
        if (a.json == null && a.code < 500) return "По этому адресу нет сервера «Бюджета»";
        return "Ошибка сервера " + a.code;
    }

    static String body(Store.Item x) throws JSONException {
        return new JSONObject().put("id", x.id).put("t", x.t).put("app", x.app).put("title", x.title).put("text", x.text).toString();
    }

    /** body == null — GET */
    static Answer call(String url, String key, String body) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000);
            h.setReadTimeout(20000);
            h.setInstanceFollowRedirects(false);
            h.setUseCaches(false);
            h.setRequestProperty("X-Key", key);
            if (body != null) {
                h.setRequestMethod("POST");
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                h.getOutputStream().write(body.getBytes("UTF-8"));
            }
            Answer a = new Answer();
            a.code = h.getResponseCode();
            InputStream in = a.code >= 400 ? h.getErrorStream() : h.getInputStream();
            if (in != null) {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] b = new byte[4096];
                int n;
                while (o.size() < 65536 && (n = in.read(b)) > 0) o.write(b, 0, n);
                try { a.json = new JSONObject(o.toString("UTF-8")); } catch (JSONException e) { a.json = null; }
            }
            return a;
        } finally { h.disconnect(); }
    }

    static void changed() { Runnable r = onChange; if (r != null) r.run(); }
}
