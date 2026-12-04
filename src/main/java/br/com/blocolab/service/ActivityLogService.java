package br.com.blocolab.service;

import br.com.blocolab.domain.ActivityLogEntity;
import br.com.blocolab.domain.AppUserEntity;
import br.com.blocolab.repository.ActivityLogRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class ActivityLogService {
    private static final Logger LOG = LoggerFactory.getLogger(ActivityLogService.class);
    private static final Pattern IP_LITERAL = Pattern.compile(
            "(?:[0-9]{1,3}(?:\\.[0-9]{1,3}){3}|[0-9a-fA-F.]*:[0-9a-fA-F:.]*)");

    private final ActivityLogRepository repository;
    private final ObjectMapper mapper;
    private final TransactionTemplate writeTransaction;
    private final boolean trustProxy;
    private final int retentionDays;

    public ActivityLogService(ActivityLogRepository repository, ObjectMapper mapper,
                              PlatformTransactionManager transactions,
                              @Value("${blocolab.trust-proxy:false}") boolean trustProxy,
                              @Value("${blocolab.activity.retention-days:365}") int retentionDays) {
        if (retentionDays < 1) {
            throw new IllegalArgumentException("blocolab.activity.retention-days must be positive");
        }
        this.repository = repository;
        this.mapper = mapper;
        this.writeTransaction = new TransactionTemplate(transactions);
        this.writeTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.trustProxy = trustProxy;
        this.retentionDays = retentionDays;
    }

    /** Supply only event metadata such as identifiers, counts and flags. */
    public void record(String action, UUID userId, String entityType, String entityId, Map<String, ?> details) {
        try {
            HttpServletRequest request = RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs
                    ? attrs.getRequest() : null;
            UUID sessionId = request != null
                    && request.getAttribute("authenticatedUser") instanceof AppUserEntity user
                    && user.getId().equals(userId) ? user.getLearnerSessionId() : null;
            String json = details == null || details.isEmpty() ? null : mapper.writeValueAsString(details);
            var entry = new ActivityLogEntity(userId, sessionId, action, entityType, entityId, Instant.now(),
                    clientAddress(request), json);

            if (TransactionSynchronizationManager.isActualTransactionActive()
                    && TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        write(entry);
                    }
                });
            } else {
                write(entry);
            }
        } catch (JsonProcessingException | RuntimeException failure) {
            logFailure(failure);
        }
    }

    private void write(ActivityLogEntity entry) {
        try {
            writeTransaction.executeWithoutResult(status -> repository.saveAndFlush(entry));
        } catch (RuntimeException failure) {
            logFailure(failure);
        }
    }

    private static void logFailure(Exception failure) {
        LOG.warn("Could not record account activity ({})", failure.getClass().getSimpleName());
    }

    private String clientAddress(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String forwarded = trustProxy ? request.getHeader("X-Forwarded-For") : null;
        if (forwarded != null) {
            String address = forwarded.split(",", 2)[0].strip();
            if (validAddress(address)) {
                return address;
            }
        }
        String remote = request.getRemoteAddr();
        return validAddress(remote) ? remote : null;
    }

    private static boolean validAddress(String address) {
        return address != null && address.length() <= 45 && IP_LITERAL.matcher(address).matches();
    }

    @Transactional(readOnly = true)
    public ActivityPage recent(UUID userId, int page, int limit) {
        if (userId == null || page < 0 || limit < 1 || limit > 100 || (long) page * limit > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Invalid activity pagination");
        }
        var entries = repository.findByUserIdOrderByOccurredAtDescIdDesc(userId, PageRequest.of(page, limit));
        return new ActivityPage(entries.map(this::toItem).getContent(), page, limit, entries.hasNext());
    }

    private ActivityItem toItem(ActivityLogEntity entry) {
        try {
            JsonNode details = entry.getDetails() == null ? null : mapper.readTree(entry.getDetails());
            return new ActivityItem(entry.getId(), entry.getAction(), entry.getEntityType(), entry.getEntityId(),
                    entry.getOccurredAt(), entry.getIpAddress(), details);
        } catch (JsonProcessingException failure) {
            throw new IllegalStateException("Invalid stored activity details", failure);
        }
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "UTC")
    @Transactional
    public void purgeExpired() {
        repository.purgeBefore(Instant.now().minus(retentionDays, ChronoUnit.DAYS));
    }

    public record ActivityPage(List<ActivityItem> items, int page, int limit, boolean hasNext) {}
    public record ActivityItem(Long id, String action, String entityType, String entityId,
                               Instant occurredAt, String ipAddress, JsonNode details) {}
}
