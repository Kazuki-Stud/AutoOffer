package AutoOffer.ai.security;

import AutoOffer.ai.config.AiProperties;
import AutoOffer.ai.exception.AiRateLimitException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class AiRateLimiter {

    private final StringRedisTemplate redis;
    private final AiProperties props;
    private final Map<String, LocalWindow> localWindows = new ConcurrentHashMap<>();

    public AiRateLimiter(ObjectProvider<StringRedisTemplate> redisProvider, AiProperties props) {
        this.redis = redisProvider.getIfAvailable();
        this.props = props;
    }

    public boolean tryConsume(UUID deviceId) {
        int limit = Math.max(1, props.rateLimitPerMinute());
        long minuteBucket = Instant.now().getEpochSecond() / 60L;
        String key = "ai:rl:" + deviceId + ":" + minuteBucket;

        if (redis != null) {
            try {
                Long count = redis.opsForValue().increment(key);
                if (count != null && count == 1L) {
                    redis.expire(key, Duration.ofSeconds(65));
                }
                if (count != null && count > limit) {
                    throw new AiRateLimitException(
                            "AI rate limit exceeded (" + limit + " requests/minute). Please retry shortly.");
                }
                return true;
            } catch (AiRateLimitException ex) {
                throw ex;
            } catch (RuntimeException ignored) {
                // Fall back to local window when Redis is temporarily unavailable
            }
        }

        localWindows.entrySet().removeIf(e -> e.getValue().bucket() < minuteBucket);
        LocalWindow window = localWindows.compute(key, (k, existing) ->
                existing == null || existing.bucket() != minuteBucket
                        ? new LocalWindow(minuteBucket, new AtomicInteger(0))
                        : existing);

        if (window.count().incrementAndGet() > limit) {
            throw new AiRateLimitException(
                    "AI rate limit exceeded (" + limit + " requests/minute). Please retry shortly.");
        }
        return true;
    }

    private record LocalWindow(long bucket, AtomicInteger count) {}
}
