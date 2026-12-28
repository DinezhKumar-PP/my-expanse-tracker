package app.expenses.tracker;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.AttributeSet;
import android.view.View;
import android.view.animation.LinearInterpolator;

/** The ring from the app's icon. It can fill up like the ones in the tracker, and turns while the app waits for something. */
public final class RingView extends View {
    // The icon has a circle with a radius of 9 and a line that is 5 wide, so it reaches out to 11.5
    private static final float RADIUS = 9 / 11.5f;
    private static final float WIDTH = 5 / 11.5f;
    private static final float FILLED = 0.69f;

    private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF circle = new RectF();
    private final ValueAnimator filling = new ValueAnimator();
    private final ValueAnimator turning = ValueAnimator.ofFloat(0, 360);
    private final ValueAnimator stopping = new ValueAnimator();
    private float filled = FILLED;
    private float angle;

    public RingView(Context context, AttributeSet attributes) {
        super(context, attributes);
        track.setStyle(Paint.Style.STROKE);
        track.setColor(context.getColor(R.color.track));
        arc.setStyle(Paint.Style.STROKE);
        arc.setStrokeCap(Paint.Cap.ROUND);
        filling.addUpdateListener((animator) -> {
            filled = (float) animator.getAnimatedValue();
            invalidate();
        });
        // Not setRotation: that would tell a screen reader about every single step
        ValueAnimator.AnimatorUpdateListener rotate = (animator) -> {
            angle = (float) animator.getAnimatedValue();
            invalidate();
        };
        turning.addUpdateListener(rotate);
        stopping.addUpdateListener(rotate);
        turning.setDuration(1_500);
        turning.setInterpolator(new LinearInterpolator());
        turning.setRepeatCount(ValueAnimator.INFINITE);
    }

    void fillTo(float share) {
        filling.cancel();
        filling.setFloatValues(filled, share);
        filling.start();
    }

    void turn(boolean on) {
        if (on == turning.isStarted()) return;
        if (on) {
            stopping.cancel();
            turning.start();
        } else {
            turning.cancel();
            stopping.setFloatValues(angle, angle < 180 ? 0 : 360);
            stopping.start();
        }
    }

    @Override
    protected void onSizeChanged(int width, int height, int oldWidth, int oldHeight) {
        float half = Math.min(width, height) / 2f;
        float radius = half * RADIUS;
        circle.set(width / 2f - radius, height / 2f - radius, width / 2f + radius, height / 2f + radius);
        track.setStrokeWidth(half * WIDTH);
        arc.setStrokeWidth(half * WIDTH);
        int start = getContext().getColor(R.color.ring_start);
        int end = getContext().getColor(R.color.ring_end);
        arc.setShader(new LinearGradient(
            circle.right, circle.top, circle.left, circle.bottom, start, end, Shader.TileMode.CLAMP));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        canvas.drawOval(circle, track);
        canvas.rotate(angle, circle.centerX(), circle.centerY());
        if (filled > 0) canvas.drawArc(circle, -90, filled * 360, false, arc);
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        turning.cancel();
        stopping.cancel();
        filling.cancel();
    }
}
