package AutoOffer.ai.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;

@Service
@RequiredArgsConstructor
public class AiMetricsService {

    private final MeterRegistry meterRegistry;

    public void recordSuccess(
            String taskType,
            String modelUsed,
            int promptTokens,
            int completionTokens,
            BigDecimal costUsd,
            long latencyMs) {
        Counter.builder("autooffer.ai.requests")
                .tag("task", taskType)
                .tag("model", modelUsed)
                .tag("status", "success")
                .register(meterRegistry)
                .increment();

        Timer.builder("autooffer.ai.latency")
                .tag("task", taskType)
                .tag("model", modelUsed)
                .register(meterRegistry)
                .record(Duration.ofMillis(Math.max(0L, latencyMs)));

        if (promptTokens > 0) {
            Counter.builder("autooffer.ai.tokens")
                    .tag("type", "prompt")
                    .tag("model", modelUsed)
                    .register(meterRegistry)
                    .increment(promptTokens);
        }
        if (completionTokens > 0) {
            Counter.builder("autooffer.ai.tokens")
                    .tag("type", "completion")
                    .tag("model", modelUsed)
                    .register(meterRegistry)
                    .increment(completionTokens);
        }
        if (costUsd != null && costUsd.doubleValue() > 0.0) {
            Counter.builder("autooffer.ai.cost.usd")
                    .tag("model", modelUsed)
                    .register(meterRegistry)
                    .increment(costUsd.doubleValue());
        }
    }

    public void recordError(String taskType, String reason) {
        Counter.builder("autooffer.ai.requests")
                .tag("task", taskType)
                .tag("model", "none")
                .tag("status", reason)
                .register(meterRegistry)
                .increment();
    }

    public void recordFeedback(int rating) {
        Counter.builder("autooffer.ai.feedback")
                .tag("rating", rating > 0 ? "positive" : "negative")
                .register(meterRegistry)
                .increment();
    }
}
