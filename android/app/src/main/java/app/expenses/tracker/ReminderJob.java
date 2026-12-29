package app.expenses.tracker;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** What Android wakes the app up with, for its reminders. */
public final class ReminderJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters job) {
        new Thread(() -> {
            Reminders.wakeUp(this);
            jobFinished(job, false);
        }).start();
        return true; // because asking the tracker takes a moment
    }

    @Override
    public boolean onStopJob(JobParameters job) {
        return true; // the network is gone, so it has to come again
    }
}
