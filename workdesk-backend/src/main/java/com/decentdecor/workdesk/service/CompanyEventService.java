package com.decentdecor.workdesk.service;

import com.decentdecor.workdesk.dto.event.CompanyEventRequest;
import com.decentdecor.workdesk.dto.event.CompanyEventResponse;
import com.decentdecor.workdesk.entity.CompanyEvent;
import com.decentdecor.workdesk.entity.Employee;
import com.decentdecor.workdesk.entity.enums.NotificationType;
import com.decentdecor.workdesk.exception.BadRequestException;
import com.decentdecor.workdesk.exception.NotFoundException;
import com.decentdecor.workdesk.mapper.EmployeeMapper;
import com.decentdecor.workdesk.repository.CompanyEventRepository;
import com.decentdecor.workdesk.repository.EmployeeRepository;
import com.decentdecor.workdesk.security.CurrentUser;
import com.decentdecor.workdesk.service.support.People;
import com.decentdecor.workdesk.util.OfficeTime;
import com.decentdecor.workdesk.util.Texts;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Upcoming company events (exhibitions, health check camps, trainings...). Admins post, change and remove them;
 * everyone sees them on the Events page. Posting notifies every active person, and the day before (from 9 am office
 * time) everyone gets a reminder once.
 */
@Service
public class CompanyEventService {
    public static final Set<String> KINDS = Set.of("EXHIBITION", "HEALTH", "TRAINING", "MEETING", "CELEBRATION", "SPORTS", "OTHER");
    private static final LocalTime REMINDER_FROM = LocalTime.of(9, 0);
    private static final int IMAGE_SIDE = 1600;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("EEE d MMM", Locale.ENGLISH);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    private final CompanyEventRepository events;
    private final EmployeeRepository employees;
    private final NotificationService notifications;
    private final People people;
    private final EmployeeMapper mapper;
    private final OfficeTime time;
    private final ImageService images;

    public CompanyEventService(CompanyEventRepository events, EmployeeRepository employees, NotificationService notifications,
                               People people, EmployeeMapper mapper, OfficeTime time, ImageService images) {
        this.images = images;
        this.events = events;
        this.employees = employees;
        this.notifications = notifications;
        this.people = people;
        this.mapper = mapper;
        this.time = time;
    }

    /** Upcoming (today on) soonest first, and the last 50 past ones newest first. */
    @Transactional(readOnly = true)
    public Map<String, List<CompanyEventResponse>> list(CurrentUser user) {
        Employee me = people.me(user);
        LocalDate today = time.today();
        return Map.of(
                "upcoming", events.findByEventDateGreaterThanEqualOrderByEventDateAscStartTimeAscIdAsc(today).stream().map(e -> toResponse(e, me, today)).toList(),
                "past", events.findTop50ByEventDateLessThanOrderByEventDateDescIdDesc(today).stream().map(e -> toResponse(e, me, today)).toList());
    }

    @Transactional
    public CompanyEventResponse create(CurrentUser user, CompanyEventRequest req) {
        Employee me = people.requireAdminRole(user);
        CompanyEvent e = new CompanyEvent();
        e.setCreatedBy(me);
        e.setCreatedAt(time.now());
        fill(e, req, true);
        events.save(e);
        if (req.announce() == null || req.announce()) tellEveryone(e, me, "📅 New event: ");
        return toResponse(e, me, time.today());
    }

    @Transactional
    public CompanyEventResponse update(CurrentUser user, Long id, CompanyEventRequest req) {
        Employee me = people.requireAdminRole(user);
        CompanyEvent e = events.findById(id).orElseThrow(() -> NotFoundException.of("Event"));
        LocalDate before = e.getEventDate();
        fill(e, req, false);
        if (!before.equals(e.getEventDate())) e.setReminderSent(false);
        if (req.announce() != null && req.announce()) tellEveryone(e, me, "📅 Event updated: ");
        return toResponse(e, me, time.today());
    }

    @Transactional
    public void delete(CurrentUser user, Long id) {
        people.requireAdminRole(user);
        CompanyEvent e = events.findById(id).orElseThrow(() -> NotFoundException.of("Event"));
        Long imageId = e.getImageId();
        events.delete(e);
        events.flush();
        images.delete(imageId);
    }

    /** The day before an event (from 9 am), everyone gets one reminder. Returns how many events were reminded. */
    @Transactional
    public int sendReminders() {
        LocalDateTime now = LocalDateTime.ofInstant(time.now(), time.zone());
        if (now.toLocalTime().isBefore(REMINDER_FROM)) return 0;
        List<CompanyEvent> due = events.findByEventDateAndReminderSentFalse(now.toLocalDate().plusDays(1));
        for (CompanyEvent e : due) {
            tellEveryone(e, null, "⏰ Tomorrow: ");
            e.setReminderSent(true);
        }
        return due.size();
    }

    // ------------------------------------------------------------ helpers

    private void fill(CompanyEvent e, CompanyEventRequest req, boolean isNew) {
        String kind = Texts.trimToEmpty(req.kind()).toUpperCase();
        if (!KINDS.contains(kind)) throw new BadRequestException("Choose the kind of event");
        boolean dateChanged = isNew || !req.date().equals(e.getEventDate());
        if (dateChanged && req.date().isBefore(time.today())) throw new BadRequestException("The date has passed: choose today or a later day");
        if (req.startTime() != null && req.endTime() != null && !req.endTime().isAfter(req.startTime())) {
            throw new BadRequestException("The end time must be after the start time");
        }
        if (req.startTime() == null && req.endTime() != null) throw new BadRequestException("Give the start time too");
        e.setTitle(req.title().strip());
        e.setKind(kind);
        e.setEventDate(req.date());
        e.setStartTime(req.startTime());
        e.setEndTime(req.endTime());
        e.setPlace(Texts.trimToEmpty(req.place()));
        e.setDetails(req.details() == null ? "" : req.details().strip());
        if (req.image() != null && !req.image().isBlank()) {
            Long old = e.getImageId();
            e.setImageId(images.store(req.image(), IMAGE_SIDE));
            images.delete(old);
        } else if (Boolean.TRUE.equals(req.removeImage()) && e.getImageId() != null) {
            Long old = e.getImageId();
            e.setImageId(null);
            images.delete(old);
        }
        e.setUpdatedAt(time.now());
    }

    private void tellEveryone(CompanyEvent e, Employee except, String prefix) {
        String text = prefix + e.getTitle() + " on " + when(e) + (e.getPlace().isBlank() ? "" : " at " + e.getPlace()) + " (see Events)";
        for (Employee p : employees.findByActiveTrue()) {
            if (except != null && p.getId().equals(except.getId())) continue;
            notifications.send(p, null, NotificationType.COMPANY_EVENT, text);
        }
    }

    static String when(CompanyEvent e) {
        String s = DAY.format(e.getEventDate());
        if (e.getStartTime() != null) {
            s += ", " + TIME.format(e.getStartTime());
            if (e.getEndTime() != null) s += " to " + TIME.format(e.getEndTime());
        }
        return s;
    }

    private CompanyEventResponse toResponse(CompanyEvent e, Employee me, LocalDate today) {
        return new CompanyEventResponse(e.getId(), e.getTitle(), e.getKind(), e.getEventDate(), e.getStartTime(), e.getEndTime(),
                e.getPlace(), e.getDetails(), e.getImageId(), e.getCreatedBy() == null ? null : mapper.toRef(e.getCreatedBy()), e.getCreatedAt(),
                ChronoUnit.DAYS.between(today, e.getEventDate()), me.isAdmin());
    }
}
