package uz.mybudget.pay;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Повторная отправка: запускается системой, когда появился интернет (и после перезагрузки телефона). */
public class SendJob extends JobService {
    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() {
            @Override public void run() { jobFinished(p, Sender.flush(getApplicationContext())); }
        }, "job").start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters p) { return true; }
}
