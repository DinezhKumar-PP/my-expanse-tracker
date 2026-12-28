package app.expenses.tracker;

import android.app.Activity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver.OnPreDrawListener;
import android.view.animation.OvershootInterpolator;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

/** What the app shows by itself, before or instead of the tracker's page: the ring, what is going on, and what can be done. */
final class Screen {
    private static final int STEP_MS = 70;

    final RingView ring;
    final EditText field;
    private final TextView problem;
    private final Button main;
    private final Button other;

    Screen(Activity activity, int title, int text) {
        activity.setContentView(R.layout.screen);
        ring = activity.findViewById(R.id.ring);
        field = activity.findViewById(R.id.field);
        problem = activity.findViewById(R.id.problem);
        main = activity.findViewById(R.id.main);
        other = activity.findViewById(R.id.other);
        activity.<TextView>findViewById(R.id.title).setText(title);
        activity.<TextView>findViewById(R.id.text).setText(text);
        slideIn(activity.findViewById(R.id.column));
    }

    void askFor(Runnable done) {
        field.setVisibility(View.VISIBLE);
        field.setOnEditorActionListener((view, action, event) -> {
            done.run();
            return true;
        });
    }

    void offer(int name, Runnable action) {
        offer(main, name, action);
    }

    void offerAlso(int name, Runnable action) {
        offer(other, name, action);
    }

    private static void offer(Button button, int name, Runnable action) {
        button.setText(name);
        button.setOnClickListener((view) -> action.run());
        button.setVisibility(View.VISIBLE);
    }

    void complain(int text) {
        problem.setText(text);
        problem.setVisibility(View.VISIBLE);
        field.requestFocus();
    }

    /** The ring turns, and there is nothing to press. */
    void beBusy(boolean isBusy) {
        ring.turn(isBusy);
        main.setEnabled(!isBusy);
        if (!isBusy) return;
        problem.setVisibility(View.GONE);
        field.getContext().getSystemService(InputMethodManager.class).hideSoftInputFromWindow(field.getWindowToken(), 0);
    }

    /** The ring stands in the middle of the screen while the app starts. From there it moves up, and the rest follows. */
    private void slideIn(ViewGroup column) {
        column.getViewTreeObserver().addOnPreDrawListener(new OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                column.getViewTreeObserver().removeOnPreDrawListener(this);
                int[] place = new int[2];
                ring.getLocationInWindow(place);
                ring.setTranslationY(column.getRootView().getHeight() / 2f - place[1] - ring.getHeight() / 2f);
                ring.animate().translationY(0).setDuration(600).setInterpolator(new OvershootInterpolator(1));
                for (int i = 1; i < column.getChildCount(); i++) {
                    View child = column.getChildAt(i);
                    child.setAlpha(0);
                    child.setTranslationY(ring.getHeight() / 4f);
                    child.animate().alpha(1).translationY(0).setDuration(400).setStartDelay(120 + (long) i * STEP_MS);
                }
                return true;
            }
        });
    }
}
