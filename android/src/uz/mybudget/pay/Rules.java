package uz.mybudget.pay;

import java.util.regex.Pattern;

/** Что считать уведомлением об оплате. Точный разбор (сумма, магазин, приход, отказ) делает «Бюджет» — parseNotif() в app.js. */
final class Rules {
    private static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final String CUR = "(?:uzs|сум|сўм|so.?m|sum)(?![\\p{L}])";
    private static final Pattern SUM = Pattern.compile(
            "\\d[\\d ,.]*" + CUR + "|(?<![\\p{L}])" + CUR + "\\s*\\d|(?:summa|сумма|amount|miqdor)\\s*[:=]?\\s*\\d", F);
    private static final Pattern CODE = Pattern.compile("(?<![\\p{L}])(?:код|kod|code|parol|пароль)[^0-9]{0,30}\\d{4,8}(?!\\d)", F);
    private static final Pattern BUY = Pattern.compile("оплачен|оплата |покупк|списан|xarid|purchase|paid", F);
    private static final Pattern SECRET = Pattern.compile("никому|не сообщ|hech kim|aytmang|bermang|do not share|never share", F);
    private static final Pattern PAY_APP = Pattern.compile(
            "wallet|кошел|google pay|humo|uzcard|payme|click|paynet|uzum|alliance|apelsin|anorbank|kapital|ipak|hamkor|tbc|sqb"
            + "|davr|asaka|xalq|infin|ziraat|octo|oson|upay|beepul|bank|банк", F);

    private Rules() {}

    /** невидимые знаки убрать, все виды пробелов — в обычный (как в «Бюджете») */
    static String clean(CharSequence s) {
        if (s == null) return "";
        return s.toString()
                .replaceAll("[\\u00ad\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\ufeff]", "")
                .replaceAll("[\\u00a0\\u1680\\u2000-\\u200a\\u202f\\u205f\\u3000\\t]", " ")
                .replace("\r", "").trim();
    }

    static String line(CharSequence s) { return clean(s).replaceAll("\\s*\\n\\s*", " "); }

    static boolean hasSum(String s) { return SUM.matcher(s).find(); }

    /** одноразовый код: с телефона не отправляем */
    static boolean isCode(String s) {
        return CODE.matcher(s).find() && (SECRET.matcher(s).find() || !BUY.matcher(s).find());
    }

    /** приложение похоже на банк или кошелёк — включено сразу, пока пользователь не решил иначе */
    static boolean looksPay(String pkg, String label) {
        return "com.google.android.gms".equals(pkg) || PAY_APP.matcher(pkg + " " + label).find();
    }
}
